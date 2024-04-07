/** @type {import('tailwindcss').Config} */
module.exports = {
  purge: ['./src/**/*.{js,jsx,ts,tsx}', './public/index.html'],
  darkMode: false, // or 'media' or 'class'
  theme: {
    extend: {},
  },
  variants: {
    extend: {
      backgroundColor: ['file'],
      borderColor: ['file'],
      borderRadius: ['file'],
      // Add other properties you need to customize for the file input
    },
  },
  plugins: [
    require('flowbite/plugin')
  ],
}

