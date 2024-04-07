#!/bin/bash

npm install -g aws-cdk
npm install -g create-react-app

# Deploy the stack and install modules for lambda functions
cd cdk-backend/lambda/generatePreSignedUrl
npm install
cd ../triggerEC2Script
npm install

cd ../../

output=$(cdk deploy --outputs-file ./cdk-outputs.json)

# Read the API URL from the outputs file
apiUrl=$(cat ./cdk-outputs.json | jq -r '.CdkBackendStack.ApiUrl')
echo "API URL: $apiUrl"

# Set the environment variable for the frontend build
export REACT_APP_API_URL=$apiUrl

cd ../frontend

npm install

npm run build

npm start


