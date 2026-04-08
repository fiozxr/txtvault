import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// YOUR FIREBASE CONFIG
const firebaseConfig = {
  apiKey: "AIzaSyBk3G7xbbSaAlDJg7T1MK7deSdZISvCW4k",
  authDomain: "textvault-5d804.firebaseapp.com",
  projectId: "textvault-5d804",
  storageBucket: "textvault-5d804.firebasestorage.app",
  messagingSenderId: "612903663752",
  appId: "1:612903663752:web:69d2da46ea0061b5d4873d"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// State Management
let currentVaultName = "";
let currentVaultPass = "";
let vaultLedger = []; 
let editingId = null; 

// DOM Elements
const authBtn = document.getElementById('auth-action-btn');
const authTitle = document.getElementById('auth-title');
const authStatus = document.getElementById('status-auth');
const dashStatus = document.getElementById('status-dash');
const newDataInput = document.getElementById('newData');
const saveNewBtn = document.getElementById('saveNewBtn');
const entriesList = document.getElementById('entriesList');

// --- UI Navigation Routing ---
window.navTo = (viewId, intent) => {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${viewId}`).classList.add('active');
    
    authStatus.innerText = ""; dashStatus.innerText = "";
    document.getElementById('vName').value = "";
    document.getElementById('vPass').value = "";
    
    if(viewId === 'auth') {
        authTitle.innerText = intent === 'create' ? "Create new Vault" : "Check existing Vault";
        authBtn.innerText = intent === 'create' ? "Initialize Vault" : "Decrypt & Open";
        authBtn.onclick = intent === 'create' ? createVault : fetchVault;
    }
    if(viewId === 'landing') {
        currentVaultName = ""; currentVaultPass = ""; vaultLedger = []; entriesList.innerHTML = "";
    }
};

// Cryptography Engine
const getDocId = (name, pass) => CryptoJS.SHA256(name + pass).toString();

// --- Core Database Functions ---

async function createVault() {
    const name = document.getElementById('vName').value;
    const pass = document.getElementById('vPass').value;
    if(!name || !pass) return authStatus.innerText = "Error: Input required.";
    
    authStatus.innerText = "Checking airspace...";
    const docId = getDocId(name, pass);
    const vaultRef = doc(db, "vaults", docId);
    
    try {
        // [ SECURITY PATCH ]: Check if the vault already exists before overwriting!
        const snap = await getDoc(vaultRef);
        if (snap.exists()) {
            return authStatus.innerText = "CRITICAL: Vault already exists! Use 'Fetch Existing' with your key to access.";
        }

        // Initial payload is an empty array
        const initialPayload = CryptoJS.AES.encrypt(JSON.stringify([]), pass).toString();
        await setDoc(vaultRef, { encryptedText: initialPayload });
        
        currentVaultName = name; currentVaultPass = pass; vaultLedger = [];
        renderLedger();
        navTo('dash');
    } catch(e) { 
        authStatus.innerText = "Encryption/Connection Failure."; 
        console.error(e);
    }
}

async function fetchVault() {
    const name = document.getElementById('vName').value;
    const pass = document.getElementById('vPass').value;
    if(!name || !pass) return authStatus.innerText = "Error: Input required.";
    
    authStatus.innerText = "Decrypting via client-side...";
    const docId = getDocId(name, pass);
    
    try {
        const snap = await getDoc(doc(db, "vaults", docId));
        if (snap.exists()) {
            const encryptedPayload = snap.data().encryptedText;
            const decryptedBytes = CryptoJS.AES.decrypt(encryptedPayload, pass);
            const originalJsonString = decryptedBytes.toString(CryptoJS.enc.Utf8);
            
            if (!originalJsonString) return authStatus.innerText = "Decryption failed. Bad key.";
            
            vaultLedger = JSON.parse(originalJsonString);
            currentVaultName = name; currentVaultPass = pass;
            renderLedger();
            navTo('dash');
        } else {
            authStatus.innerText = "Vault not found. Check identifier/key.";
        }
    } catch(e) { authStatus.innerText = "Fetch Error."; console.error(e); }
}

async function syncToCloud() {
    dashStatus.innerText = "Encrypting & Syncing...";
    const stringifiedLedger = JSON.stringify(vaultLedger);
    const encryptedPayload = CryptoJS.AES.encrypt(stringifiedLedger, currentVaultPass).toString();
    
    try {
        await setDoc(doc(db, "vaults", getDocId(currentVaultName, currentVaultPass)), { encryptedText: encryptedPayload });
        dashStatus.innerText = "Ledger Synced.";
        setTimeout(() => dashStatus.innerText = "", 3000);
    } catch (e) {
        dashStatus.innerText = "Sync Failed!";
    }
}

// --- Dashboard Logic ---

saveNewBtn.onclick = async () => {
    const text = newDataInput.value;
    if(!text.trim()) return;

    if (editingId) {
        const index = vaultLedger.findIndex(e => e.id === editingId);
        if(index > -1) vaultLedger[index].text = text;
        editingId = null;
        saveNewBtn.innerText = "Encrypt & Append";
    } else {
        const newEntry = {
            id: Date.now(),
            date: new Date().toLocaleString(),
            text: text
        };
        vaultLedger.unshift(newEntry);
    }
    
    newDataInput.value = ""; 
    renderLedger();
    await syncToCloud();
};

window.editEntry = (id) => {
    const entry = vaultLedger.find(e => e.id === id);
    if(entry) {
        newDataInput.value = entry.text;
        editingId = id;
        saveNewBtn.innerText = "Update Existing Row";
        window.scrollTo(0, 0);
    }
};

window.copyEntry = async (id) => {
    const entry = vaultLedger.find(e => e.id === id);
    if(entry) {
        await navigator.clipboard.writeText(entry.text);
        dashStatus.innerText = "Copied to clipboard!";
        setTimeout(() => dashStatus.innerText = "", 2000);
    }
};

function renderLedger() {
    entriesList.innerHTML = "";
    if (vaultLedger.length === 0) {
        entriesList.innerHTML = "<p style='color:#555; text-align:center;'>Vault is empty.</p>";
        return;
    }
    
    vaultLedger.forEach(entry => {
        const card = document.createElement('div');
        card.className = "entry-card";
        
        card.innerHTML = `
            <div class="entry-meta">
                <span>[ID: ${entry.id.toString().slice(-6)}]</span>
                <span>${entry.date}</span>
            </div>
            <div class="entry-content" id="content-${entry.id}"></div>
            <div class="entry-actions">
                <button class="action-btn" onclick="copyEntry(${entry.id})">Copy</button>
                <button class="action-btn" onclick="editEntry(${entry.id})">Edit</button>
            </div>
        `;
        entriesList.appendChild(card);
        
        document.getElementById(`content-${entry.id}`).innerText = entry.text;
    });
}
