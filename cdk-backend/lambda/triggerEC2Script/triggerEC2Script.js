const { EC2Client, DescribeVpcsCommand,DescribeImagesCommand, DescribeKeyPairsCommand,CreateSecurityGroupCommand, AuthorizeSecurityGroupIngressCommand, RunInstancesCommand } = require("@aws-sdk/client-ec2");

exports.handler = async (event) => {
  const ec2Client = new EC2Client({ region: process.env.AWS_REGION });
  // Parse the necessary information from the Lambda trigger event
  const { id, bucketName, fileName, inputText } = event;

  // Find the latest Amazon Linux 2 AMI ID
  async function findLatestAmi() {
    const command = new DescribeImagesCommand({
      Filters: [
        { Name: 'name', Values: ['amzn2-ami-hvm-*-x86_64-gp2'] },
      ],
      Owners: ['amazon']
    });

    try {
      const data = await ec2Client.send(command);
      const images = data.Images;
      images.sort((a, b) => new Date(b.CreationDate) - new Date(a.CreationDate));
      return images[0].ImageId;
    } catch (error) {
      console.error("Error finding the latest AMI:", error);
      throw error;
    }
  }

  // Find an existing Key Pair name
  async function findKeyName() {
    const command = new DescribeKeyPairsCommand({});
    try {
      const data = await ec2Client.send(command);
      return data.KeyPairs.length > 0 ? data.KeyPairs[0].KeyName : null;
    } catch (error) {
      console.error("Error finding a Key Pair name:", error);
      throw error;
    }
  }


  async function getDefaultVpcId() {
    // Describe VPCs
    const vpc_command = new DescribeVpcsCommand({});
    try {
      const response = await ec2Client.send(vpc_command);
      const defaultVpc = response.Vpcs.find(vpc => vpc.IsDefault);
      return defaultVpc ? defaultVpc.VpcId : null;
    } catch (error) {
      console.error("Error retrieving VPC ID:", error);
      throw error;
    }
  }
  const vpcId = await getDefaultVpcId();

  const generateUniqueName = () => {
    // Generates a unique name for each instance.
    return `MyInstance-${new Date().getTime()}`;
  };


  const outputFileName=fileName.split('.txt')[0]+'_output.txt';
  // Define the script which will be executed in the EC2
  // This script will be executed after the instance starting
  const userDataScript = 
  `#!/bin/bash
  # Install AWS CLI
  sudo apt-get update -y
  curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
  unzip awscliv2.zip
  sudo ./aws/install
  # Retrieve input text from DynamoDB and download file from S3
  aws s3 cp s3://${bucketName}/${fileName} /var/tmp/${fileName}
  echo ":${inputText}" >> /var/tmp/${fileName}
  # Upload the modified file to S3
  echo start upload to s3
  aws s3 cp /var/tmp/${fileName} s3://${bucketName}/${outputFileName}
  echo finish upload to s3
  # Update DynamoDB record (assuming AWS CLI is configured with the necessary permissions)
  aws dynamodb update-item --table-name FileTable --key '{"id": {"S": "${id}"}}' --update-expression "SET output_file_path = :p" --expression-attribute-values '{":p": {"S": "s3://${bucketName}/${outputFileName}"}}'
  echo finish upload to dynamodb table
  export PROCESS_STATUS="DONE"
  echo $PROCESS_STATUS
  sudo shutdown -h now
  
  `;

  const amiId = await findLatestAmi(); 
  const keyName = await findKeyName(); 

  

  try {
    if (!vpcId) {
      throw new Error("Default VPC not found");
    }
    // Create a security group
    const createSgResponse = await ec2Client.send(new CreateSecurityGroupCommand({
      Description: 'Security group for SSH access',
      GroupName: 'AccessSSH' + Date.now(), // Create an unique name
      VpcId: vpcId, 
    }));
    
    const securityGroupId = createSgResponse.GroupId;

    console.log("Security Group Created: ", securityGroupId);

    // Authorize inbound SSH traffic
    await ec2Client.send(new AuthorizeSecurityGroupIngressCommand({
      GroupId: securityGroupId,
      IpPermissions: [{
        IpProtocol: 'tcp',
        FromPort: 22,
        ToPort: 22,
        IpRanges: [{ CidrIp: '0.0.0.0/0', Description: 'SSH access from anywhere' }],
      }],
    }));

    // Launch an EC2 instance with the user data script
    const instanceParams = {
      InstanceInitiatedShutdownBehavior: 'terminate',
      ImageId: amiId,
      InstanceType: 't2.small',
      IamInstanceProfile: {
        Arn: process.env.INSTANCE_PROFILE_ARN, 
      },
      KeyName: keyName,     
      UserData: Buffer.from(userDataScript).toString('base64'),   // Pass the user data script to the instance
      SecurityGroupIds: [securityGroupId],
      MinCount: 1,
      MaxCount: 1,
      TagSpecifications: [
        {
          ResourceType: 'instance',
          Tags: [
            {
              Key: 'Name',
              Value: generateUniqueName() // Sets a unique name for each instance
            }
          ]
        }
      ],
    };
    const runCommand = new RunInstancesCommand(instanceParams);
    const launchResult = await ec2Client.send(runCommand);
  
    console.log('EC2 Instance launched', launchResult);
    return launchResult;
  } catch (error) {
    console.error('Error launching EC2 instance', error);
    throw error;
  }
};
