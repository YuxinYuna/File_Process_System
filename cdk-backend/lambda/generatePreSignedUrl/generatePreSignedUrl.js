const { S3Client, PutObjectCommand} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { DynamoDBDocumentClient, PutCommand } = require("@aws-sdk/lib-dynamodb");
const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { LambdaClient, InvokeCommand } = require("@aws-sdk/client-lambda");
const { nanoid } = require('nanoid');

// Initialize the S3 client
const s3Client = new S3Client({ region: process.env.AWS_REGION });
const bucketName = process.env.BUCKET_NAME;

const generatePreSignedUrl = async (bucketName, key) => {
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: key,
  });

  // Expires in 60 seconds
  const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 60 });
  return signedUrl;
};

// Initialize the DynamoDB document client
const dynamoDBClient = DynamoDBDocumentClient.from(new DynamoDBClient({ 
  region: process.env.AWS_REGION 
}));
const lambdaClient = new LambdaClient({ 
  region: process.env.AWS_REGION 
});

exports.handler = async (event) => {
  try {
    const { fileName, inputText } = JSON.parse(event.body);
    const preSignedUrl = await generatePreSignedUrl(bucketName, fileName);

    // Create an ID for the itmes
    const id = nanoid();

    // Save the data to DynamoDB
    await dynamoDBClient.send(new PutCommand({
      TableName: process.env.DYNAMODB_TABLE_NAME,
      Item: {
        id: id,
        input_text: inputText,
        input_file_path: `s3://${bucketName}/${fileName}`
      }
    }));

    // Invoke another Lambda function for EC2 operations
    const ec2TriggerPayload = {
      id,
      bucketName,
      fileName,
      inputText
    };
    await lambdaClient.send(new InvokeCommand({
      FunctionName: process.env.EC2_TRIGGER_LAMBDA_ARN,
      InvocationType: 'Event', 
      Payload: Buffer.from(JSON.stringify(ec2TriggerPayload))
    }));

    // Return the pre-signed URL and the ID of the DynamoDB entry
    return {
      statusCode: 200,
      headers: { 
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ preSignedUrl, id }),
    };
  } catch (error) {
    console.error(error);
    return {
      statusCode: error.statusCode || 500,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: error.message }),
    };
  }
};
