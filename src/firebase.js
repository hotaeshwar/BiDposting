// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyD7R5rPKSBroevFcAyqDsu1HnQaNnaEc4g",
  authDomain: "workdistribution-24d8a.firebaseapp.com",
  projectId: "workdistribution-24d8a",
  storageBucket: "workdistribution-24d8a.firebasestorage.app",
  messagingSenderId: "193272619048",
  appId: "1:193272619048:web:57784faad9f4a3da06d51d"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and Firestore
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
