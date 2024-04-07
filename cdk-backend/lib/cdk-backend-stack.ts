import * as cdk from '@aws-cdk/core';
import * as s3 from '@aws-cdk/aws-s3';
import * as lambda from '@aws-cdk/aws-lambda';
import * as apigateway from '@aws-cdk/aws-apigateway';
import * as dynamodb from '@aws-cdk/aws-dynamodb';
import * as iam from '@aws-cdk/aws-iam';

export class CdkBackendStack extends cdk.Stack {
  // Define the bucket as a property of the class so it can be referenced in the Lambda function
  public readonly uploadBucket: s3.Bucket;
  // Define the DynamoDB table as a property of the class
  public readonly table: dynamodb.Table;
  // Define the apiUrl which will be passed to the frontend
  public readonly apiUrl: cdk.CfnOutput;

  constructor(scope: cdk.Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Create the S3 bucket with CORS enabled
    this.uploadBucket = new s3.Bucket(this, 'UploadBucket', {
      cors: [{
        allowedMethods: [s3.HttpMethods.PUT],
        allowedOrigins: ['*'], 
        allowedHeaders: ['*'],
        maxAge: 3000,
      }],
      removalPolicy: cdk.RemovalPolicy.DESTROY, 
    });

    // Define the IAM role for EC2
    const ec2Role = new iam.Role(this, 'EC2Role', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      description: 'Role that has permissions for various AWS services',
    });

    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonDynamoDBFullAccess'));
    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEC2FullAccess'));
    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonS3FullAccess'));
    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AWSLambda_FullAccess'));
    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'));
    ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('EC2InstanceConnect'));

    const instanceProfile = new iam.CfnInstanceProfile(this, 'InstanceProfile', {
      roles: [ec2Role.roleName],
    });

    // Define the IAM role for Lambda
    const lambdaRole = new iam.Role(this, 'lambdaRole', {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
      description: 'Role that has permissions for various AWS services',
    });

    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonDynamoDBFullAccess'));
    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonEC2FullAccess'));
    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonS3FullAccess'));
    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AWSLambda_FullAccess'));
    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole'));
    lambdaRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('EC2InstanceConnect'));
    


    // Create the Lambda function for triggering EC2 instance
    const triggerEC2Function = new lambda.Function(this, 'TriggerEC2Function', {
      runtime: lambda.Runtime.NODEJS_16_X,
      timeout: cdk.Duration.seconds(120),
      handler: 'triggerEC2Script.handler', 
      code: lambda.Code.fromAsset('lambda/triggerEC2Script'), 
      role: lambdaRole,
      environment: {
        INSTANCE_PROFILE_ARN: instanceProfile.attrArn,
      },
      
  });
    

    // Create the Lambda function for generating pre-signed URLs
    const preSignedUrlFunction = new lambda.Function(this, 'PreSignedUrlFunction', {
      runtime: lambda.Runtime.NODEJS_16_X,
      timeout: cdk.Duration.seconds(60), 
      handler: 'generatePreSignedUrl.handler', 
      code: lambda.Code.fromAsset('lambda/generatePreSignedUrl'), 
      role: lambdaRole,
      environment: {
        BUCKET_NAME: this.uploadBucket.bucketName,
        EC2_TRIGGER_LAMBDA_ARN: triggerEC2Function.functionArn
      },
    });

    // Add the environment variable to the `generatePreSignedUrl` Lambda function
    preSignedUrlFunction.addEnvironment('EC2_TRIGGER_LAMBDA_ARN', triggerEC2Function.functionArn);
    
    // Grant the Lambda function permission to put objects in the bucket
    this.uploadBucket.grantPut(preSignedUrlFunction);

    // IAM policy to allow the Lambda function to pass the role to EC2 instances
    triggerEC2Function.addToRolePolicy(new iam.PolicyStatement({
      actions: ['iam:PassRole'],
      resources: [ec2Role.roleArn],
      conditions: {
        StringEquals: { "iam:PassedToService": "ec2.amazonaws.com" },
      },
    }));

    // Create the API Gateway for the pre-signed URL Lambda function
    const api = new apigateway.RestApi(this, 'ApiGateway', {
      restApiName: 'PreSignedUrlService',
      description: 'Endpoint for generating pre-signed S3 URLs.'
    });
    // Output the URL of the API Gateway
    this.apiUrl = new cdk.CfnOutput(this, 'ApiUrl', {
      value: api.url,
    });

    // Define the API Gateway resource and method for generating pre-signed URLs
    const preSignedUrlResource = api.root.addResource('generate-presigned-url');
     // Add the Get method
    preSignedUrlResource.addMethod('GET', new apigateway.LambdaIntegration(preSignedUrlFunction));
     // Add the POST method
    preSignedUrlResource.addMethod('POST', new apigateway.LambdaIntegration(preSignedUrlFunction));
    
    // Create the DynamoDB table
    this.table = new dynamodb.Table(this, 'MyTable', {
      partitionKey: { name: 'id', type: dynamodb.AttributeType.STRING },
      tableName: 'FileTable', // Optional: AWS will auto-generate a name if not provided
      removalPolicy: cdk.RemovalPolicy.DESTROY, // NOT recommended for production code
    });

    // Update the Lambda function to include the DynamoDB table name in the environment variables
    preSignedUrlFunction.addEnvironment('DYNAMODB_TABLE_NAME', this.table.tableName);

    // Grant the Lambda function permissions to read and write to the DynamoDB table
    this.table.grantReadWriteData(preSignedUrlFunction);



  }
}

