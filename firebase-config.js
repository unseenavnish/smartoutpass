
import { initializeApp } from
"https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js";

import { getAuth } from
"https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";

import { getDatabase } from
"https://www.gstatic.com/firebasejs/12.4.0/firebase-database.js";

// Firebase Configuration

const firebaseConfig = {
    apiKey: "AIzaSyBxyW9N4QknPYfub-0R0BZnXQtIGDQ3HFk",
    authDomain: "smartoutpass.firebaseapp.com",
    databaseURL: "https://smartoutpass-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "smartoutpass",
    storageBucket: "smartoutpass.firebasestorage.app",
    messagingSenderId: "716740730637",
    appId: "1:716740730637:web:61e9841343570a03229a44",
    measurementId: "G-DV0HQNLVNF"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Authentication
const auth = getAuth(app);

// Realtime Database
const database = getDatabase(app);

// Export
export { app, auth, database };