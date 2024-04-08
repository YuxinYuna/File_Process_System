# File Process System
This system can upload the txt file and text to AWS s3 and then saved to DynamoDB. When the file is uploaded, a script immediately starts to create an EC2 instance, concatenates the text into the file, and re-uploads the output file to DynamoDB.

![alt text](frontend/public/image.png) 
### To run this project:
The project runs locally at localhost: 3000, assuming you've created an AWS account, installed the AWS CLI, and configured it.
Please run this command:
```
./run.sh
```
When the file is successfully submitted, you can check if the text be appended to the file by running this command:
```
aws s3 cp s3://${bucket_name}/${file_output_name} local_file_path
cat local_file_path
```
```
% aws s3 cp s3://cdkbackendstack-uploadbucketd2c1da78-wku8xvjlkuqg/test_output.txt result.txt
download: s3://cdkbackendstack-uploadbucketd2c1da78-wku8xvjlkuqg/test_output.txt to ./result.txt
% cat result.txt
hello
world:This is a test
```
