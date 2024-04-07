import React, { useState} from 'react';


const FileUpload = () => {
  const [inputText, setInputText] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  const apiUrl = process.env.REACT_APP_API_URL;


  const handleInputChange = (e) => setInputText(e.target.value);
  const handleFileChange = (e) => setFile(e.target.files[0]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Reset error message
    setError('');
    // Reset success message
    setSuccess('');

    // Validation checks
    if (!inputText.trim()) {
      setError('Please provide input text.');
      return;
    }
    if (!file) {
      setError('Please select a file to upload.');
      return;
    }
    if (!file.name.endsWith('.txt')) {
      setError('Please upload a file with a .txt extension.');
      return;
    }
    else {
      setSuccess('Submit successfully! Please login to the AWS console to check the process.')
      
    }

    try {
      // Get the pre-signed URL
      const response = await fetch(apiUrl+'generate-presigned-url', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, inputText }),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to get the pre-signed URL.');
      }

      const { preSignedUrl, id } = await response.json();

      // Upload the file to S3
      const uploadResponse = await fetch(preSignedUrl, {
        method: 'PUT',
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload the file.');
      }

      console.log('File uploaded:', file.name);
      console.log('DynamoDB record ID:', id);
    } catch (uploadError) {
      setError(uploadError.message);
    }
  };

  return (
    <div className='form-container'>
      <div className="form-box">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="label_text">Input Text:</label>
            <input
              type="text"
              value={inputText}
              onChange={handleInputChange}
              className="input-field"
              placeholder="Enter some text"
            />
          </div>
          <div>
            <label className="label_text">Upload TXT File:</label>
            <input
              type="file"
              onChange={handleFileChange}
              className="file-input"
            />
          </div>
          <p className="text-red-500">{error}</p>
          <p className="text-green-500">{success}</p>
          <button
            type="submit"
            className="submit-button"
          >
            Submit
          </button>
        </form>
      </div>
    </div>
  );

};

export default FileUpload;
