import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyB4Q4DaZZk2O5YnziJQwphppjGjQlPWk8U",
  authDomain: "vdn-lomo.firebaseapp.com",
  projectId: "vdn-lomo",
  storageBucket: "vdn-lomo.firebasestorage.app",
  messagingSenderId: "416625146452",
  appId: "1:416625146452:web:b83173566831ec92cf4bc1"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);