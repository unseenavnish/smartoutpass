// ==========================================
// SMART HOSTEL OUTPASS SYSTEM
// MAIN JAVASCRIPT
// ==========================================

import { auth, database } from "./firebase-config.js";

import {
    signInAnonymously,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js";

import {
    ref,
    set,
    get,
    update,
    onValue,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.4.0/firebase-database.js";


// ==========================================
// GLOBAL VARIABLES
// ==========================================

let currentUser = null;
let isWarden = false;

let requestsUnsubscribe = null;
let scanner = null;

let lastTrackingToken = "";
let lastRequestId = "";

const sections = [
    "homeSection",
    "applySection",
    "successSection",
    "trackSection",
    "wardenLoginSection",
    "wardenDashboard",
    "guardSection"
];


// ==========================================
// HELPER FUNCTIONS
// ==========================================

function element(id) {
    return document.getElementById(id);
}

function showSection(sectionId) {

    sections.forEach(id => {
        element(id).classList.add("hidden");
    });

    element(sectionId).classList.remove("hidden");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}

function showMessage(container, message, type = "pending") {

    container.replaceChildren();

    const box = document.createElement("div");

    box.className = `status-card ${type}`;

    box.textContent = message;

    container.appendChild(box);
}

function generateToken(length = 24) {

    const characters =
        "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    const random = new Uint8Array(length);

    crypto.getRandomValues(random);

    let token = "";

    random.forEach(number => {
        token += characters[number % characters.length];
    });

    return token;
}

function formatDate(date) {

    const [year, month, day] = date.split("-");

    return `${day}/${month}/${year.slice(-2)}`;
}

function formatTime(time) {

    const [hours, minutes] = time.split(":").map(Number);

    const period = hours >= 12 ? "PM" : "AM";

    const hour = hours % 12 || 12;

    return `${hour}:${String(minutes).padStart(2, "0")} ${period}`;
}

function addText(parent, label, value) {

    const p = document.createElement("p");

    const strong = document.createElement("strong");

    strong.textContent = `${label}: `;

    p.append(strong, document.createTextNode(String(value ?? "-")));

    parent.appendChild(p);
}


// ==========================================
// NAVIGATION
// ==========================================

element("applyBtn").addEventListener("click", () => {
    showSection("applySection");
});

element("trackBtn").addEventListener("click", () => {
    showSection("trackSection");
});

element("wardenNavBtn").addEventListener("click", () => {

    if (isWarden) {
        showSection("wardenDashboard");
    } else {
        showSection("wardenLoginSection");
    }

});

element("guardBtn").addEventListener("click", async () => {

    showSection("guardSection");

    await startScanner();

});

document.querySelectorAll("[data-back]").forEach(button => {

    button.addEventListener("click", async () => {

        await stopScanner();

        showSection(button.dataset.back);

    });

});

element("successTrackBtn").addEventListener("click", () => {

    element("trackID").value = lastRequestId;

    showSection("trackSection");

    element("trackForm").requestSubmit();

});


// ==========================================
// AUTHENTICATION
// ==========================================

async function ensureStudentSession() {

    if (auth.currentUser) {
        return auth.currentUser;
    }

    const result = await signInAnonymously(auth);

    return result.user;
}

async function checkWarden(user) {

    if (!user || user.isAnonymous) {
        return false;
    }

    const snapshot = await get(
        ref(database, `wardens/${user.uid}`)
    );

    return snapshot.exists() &&
           snapshot.val().active === true;
}

onAuthStateChanged(auth, async user => {

    currentUser = user;

    try {

        isWarden = await checkWarden(user);

        if (isWarden) {
            loadWardenDashboard();
        }

    } catch (error) {

        console.error("Authentication error:", error);

        isWarden = false;

    }

});


// ==========================================
// STUDENT OUTPASS FORM
// ==========================================

element("outpassForm").addEventListener("submit", async event => {

    event.preventDefault();

    const button = event.submitter;

    button.disabled = true;

    button.textContent = "Submitting...";

    try {

        const user = await ensureStudentSession();

        const studentName = element("studentName").value.trim();

        const rollNumber = element("rollNumber").value.trim();

        const roomNumber = element("roomNumber").value.trim();

        const phoneNumber = element("phoneNumber").value.trim();

        const destination = element("destination").value.trim();

        const reason = element("reason").value.trim();

        const returnDate = element("returnDate").value;

        const returnTime = element("returnTime").value;

        if (!/^[0-9]{10}$/.test(phoneNumber)) {
            throw new Error("Enter a valid 10-digit mobile number.");
        }

        const returnDateTime = new Date(
            `${returnDate}T${returnTime}`
        );

        if (
            !Number.isFinite(returnDateTime.getTime()) ||
            returnDateTime <= new Date()
        ) {
            throw new Error("Please select a future return date and time.");
        }

        // Short display ID and separate private tracking token

        const requestId = generateToken(6);

        const trackingToken = generateToken(24);

        const verificationToken = generateToken(32);

        const requestData = {

            requestId,
            trackingToken,
            verificationToken,

            ownerUid: user.uid,

            studentName,
            rollNumber,
            roomNumber,
            phoneNumber,

            destination,
            reason,

            departureTime: serverTimestamp(),

            returnDate: formatDate(returnDate),

            returnTime: formatTime(returnTime),

            returnAt: returnDateTime.getTime(),

            status: "pending",

            createdAt: serverTimestamp()

        };

        // Store using a long random key.
        // Firebase Rules will validate ownership and fields.

        await set(
            ref(database, `outpasses/${trackingToken}`),
            requestData
        );
        lastTrackingToken = trackingToken;
lastRequestId = requestId;

// Save Request ID and its token on this device
const savedRequests = JSON.parse(
    localStorage.getItem("smartOutpassRequests") || "{}"
);

savedRequests[requestId] = trackingToken;

localStorage.setItem(
    "smartOutpassRequests",
    JSON.stringify(savedRequests)
);
        

       

        element("generatedID").textContent = requestId;

        showSection("successSection");

        // Give student the private tracking token too.
        const box = document.querySelector(".request-id-box");

        let tokenBox = element("privateTrackingToken");

        if (!tokenBox) {

            tokenBox = document.createElement("p");

            tokenBox.id = "privateTrackingToken";

            tokenBox.style.cssText =
                "font-size:11px;overflow-wrap:anywhere;margin-top:15px;";

            box.appendChild(tokenBox);
        }

        tokenBox.textContent =
    "Save your 6-character Request ID to track this request on this device.";

        element("outpassForm").reset();

    } catch (error) {

        console.error(error);

        alert(error.message || "Unable to submit request.");

    } finally {

        button.disabled = false;

        button.textContent = "Submit Request →";

    }

});


// ==========================================
// ==========================================
// STUDENT TRACKING
// ==========================================

element("trackForm").addEventListener("submit", async event => {

    event.preventDefault();

    const enteredId = element("trackID").value
        .trim()
        .toUpperCase();

    const result = element("statusResult");
    const qrContainer = element("qrContainer");

    qrContainer.classList.add("hidden");

    showMessage(result, "Checking request...");

    try {

        let token = "";

        // Tracking using 6-character Request ID
        if (/^[A-Z2-9]{6}$/.test(enteredId)) {

            const savedRequests = JSON.parse(
                localStorage.getItem("smartOutpassRequests") || "{}"
            );

            token = savedRequests[enteredId];

            if (!token) {
                throw new Error(
                    "Request ID not found on this device."
                );
            }

        }

        // Existing 24-character tracking token
        else if (/^[A-Z2-9]{24}$/.test(enteredId)) {

            token = enteredId;

        }

        else {

            throw new Error(
                "Please enter a valid 6-character Request ID."
            );

        }

        // Fetch request from Firebase
        const snapshot = await get(
            ref(database, `outpasses/${token}`)
        );

        if (!snapshot.exists()) {
            throw new Error("Request not found.");
        }

        const data = snapshot.val();

        result.replaceChildren();

        const card = document.createElement("div");

        card.className = "status-card";

        addText(card, "Request ID", data.requestId);
        addText(card, "Student", data.studentName);
        addText(card, "Destination", data.destination);
        addText(card, "Return Date", data.returnDate);
        addText(card, "Return Time", data.returnTime);

        const status = document.createElement("span");

        status.className = `status-badge ${data.status}`;
        status.textContent = data.status.toUpperCase();

        card.appendChild(status);
        result.appendChild(card);

        // Generate QR after Warden approval
        if (data.status === "approved") {

            qrContainer.classList.remove("hidden");

            element("qrcode").replaceChildren();

            const verificationURL =
                `${window.location.origin}${window.location.pathname}` +
                `?verify=${encodeURIComponent(token)}`;

            new QRCode(element("qrcode"), {

                text: verificationURL,
                width: 220,
                height: 220,
                correctLevel: QRCode.CorrectLevel.H

            });

        }

    } catch (error) {

        console.error(error);

        showMessage(
            result,
            error.message || "Unable to check request.",
            "rejected"
        );

    }

});

// ==========================================
// WARDEN LOGIN
// ==========================================

element("wardenLoginForm").addEventListener("submit", async event => {

    event.preventDefault();

    const email = element("wardenEmail").value.trim();

    const password = element("wardenPassword").value;

    const loginError = element("loginError");

    loginError.textContent = "Logging in...";

    try {

        const result = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        const allowed = await checkWarden(result.user);

        if (!allowed) {

            await signOut(auth);

            throw new Error("This account is not authorized as warden.");

        }

        isWarden = true;

        loginError.textContent = "";

        element("wardenLoginForm").reset();

        showSection("wardenDashboard");

        loadWardenDashboard();

    } catch (error) {

        console.error(error);

        loginError.textContent =
            error.message || "Login failed.";

    }

});


// ==========================================
// WARDEN DASHBOARD
// ==========================================

function loadWardenDashboard() {

    if (!isWarden) return;

    if (requestsUnsubscribe) {
        requestsUnsubscribe();
    }

    const requestsRef = ref(database, "outpasses");

    requestsUnsubscribe = onValue(

        requestsRef,

        snapshot => {

            const requests = snapshot.val() || {};

            const entries = Object.entries(requests);

            element("totalCount").textContent = entries.length;

            element("pendingCount").textContent =
                entries.filter(([, r]) => r.status === "pending").length;

            element("approvedCount").textContent =
                entries.filter(([, r]) => r.status === "approved").length;

            element("rejectedCount").textContent =
                entries.filter(([, r]) => r.status === "rejected").length;

            renderRequests(entries);

        },

        error => {

            console.error(error);

            element("requestsList").textContent =
                "Unable to load requests. Check Firebase Rules.";

        }

    );

}


// ==========================================
// DISPLAY REQUESTS
// ==========================================

function renderRequests(entries) {

    const container = element("requestsList");

    container.replaceChildren();

    if (entries.length === 0) {

        container.textContent = "No outpass requests found.";

        return;

    }

    entries.sort((a, b) =>
        (b[1].createdAt || 0) - (a[1].createdAt || 0)
    );

    entries.forEach(([token, data]) => {

        const card = document.createElement("div");

        card.className = "request-card";

        const heading = document.createElement("h4");

        heading.textContent =
            `${data.studentName} — ${data.requestId}`;

        card.appendChild(heading);

        addText(card, "Roll Number", data.rollNumber);

        addText(card, "Room", data.roomNumber);

        addText(card, "Phone", data.phoneNumber);

        addText(card, "Destination", data.destination);

        addText(card, "Reason", data.reason);

        addText(
            card,
            "Departure",
            data.departureTime
                ? new Date(data.departureTime).toLocaleString("en-IN")
                : "Processing"
        );

        addText(card, "Return Date", data.returnDate);

        addText(card, "Return Time", data.returnTime);

        const badge = document.createElement("span");

        badge.className = `status-badge ${data.status}`;

        badge.textContent = data.status.toUpperCase();

        card.appendChild(badge);

        if (data.status === "pending") {

            const actions = document.createElement("div");

            actions.className = "request-actions";

            const approve = document.createElement("button");

            approve.className = "approve-btn";

            approve.textContent = "Approve";

            const reject = document.createElement("button");

            reject.className = "reject-btn";

            reject.textContent = "Reject";

            approve.onclick = () => {
                changeRequestStatus(token, "approved");
            };

            reject.onclick = () => {
                changeRequestStatus(token, "rejected");
            };

            actions.append(approve, reject);

            card.appendChild(actions);

        }

        container.appendChild(card);

    });

}


// ==========================================
// APPROVE / REJECT
// ==========================================

async function changeRequestStatus(token, status) {

    if (!isWarden) {
        alert("Unauthorized action.");
        return;
    }

    try {

        const requestRef = ref(
            database,
            `outpasses/${token}`
        );

        const snapshot = await get(requestRef);

        if (!snapshot.exists()) {
            throw new Error("Request not found.");
        }

        const data = snapshot.val();

        if (data.status !== "pending") {
            throw new Error("Request has already been processed.");
        }

        await update(requestRef, {

            status: status,

            reviewedAt: serverTimestamp(),

            reviewedBy: auth.currentUser.uid

        });

    } catch (error) {

        console.error(error);

        alert(error.message || "Unable to update request.");

    }

}


// ==========================================
// WARDEN LOGOUT
// ==========================================

element("logoutBtn").addEventListener("click", async () => {

    try {

        if (requestsUnsubscribe) {

            requestsUnsubscribe();

            requestsUnsubscribe = null;

        }

        await signOut(auth);

        currentUser = null;

        isWarden = false;

        showSection("homeSection");

    } catch (error) {

        alert(error.message);

    }

});


// ==========================================
// GUARD QR VERIFICATION
// ==========================================


async function verifyPass(token) {

    const result = element("guardResult");

    showMessage(result, "Checking student outpass...");

    try {

        // Check token format
        if (!/^[A-Z2-9]{24}$/.test(token)) {
            throw new Error("Invalid QR Code");
        }

        // Get actual student record from Firebase
        const snapshot = await get(
            ref(database, `outpasses/${token}`)
        );

        if (!snapshot.exists()) {
            throw new Error("Outpass not found");
        }

        const data = snapshot.val();

        result.replaceChildren();

        // Create details card
        const card = document.createElement("div");

        card.className = "status-card";

        const heading = document.createElement("h3");
        heading.textContent = "Student Outpass Details";

        card.appendChild(heading);

        // Current status
        const status = document.createElement("div");

        status.className = `status-badge ${data.status}`;

        status.textContent = data.status.toUpperCase();

        status.style.margin = "15px 0";

        card.appendChild(status);

        // Student information
        addText(card, "Student Name", data.studentName);
        addText(card, "Roll Number", data.rollNumber);
        addText(card, "Room Number", data.roomNumber);
        addText(card, "Mobile Number", data.phoneNumber);
        addText(card, "Destination", data.destination);
        addText(card, "Reason", data.reason);

        // Timing
        addText(
            card,
            "Departure Time",
            data.departureTime
                ? new Date(data.departureTime)
                    .toLocaleString("en-IN", {
                        dateStyle: "short",
                        timeStyle: "short"
                    })
                : "Not available"
        );

        addText(card, "Expected Return Date", data.returnDate);
        addText(card, "Expected Return Time", data.returnTime);

        addText(card, "Request ID", data.requestId);

        result.appendChild(card);

    } catch (error) {

        console.error(error);

        showMessage(
            result,
            error.message || "Unable to verify outpass",
            "rejected"
        );

    }

}



// ==========================================
// QR SCANNER
// ==========================================

async function startScanner() {

    if (scanner) return;

    if (typeof Html5Qrcode === "undefined") {

        showMessage(
            element("guardResult"),
            "QR scanner library could not load.",
            "rejected"
        );

        return;
    }

    try {

        scanner = new Html5Qrcode("reader");

        await scanner.start(

            { facingMode: "environment" },

            { fps: 10, qrbox: 230 },

            async decodedText => {

                try {

                    const url = new URL(decodedText);

                    const token = url.searchParams.get("verify");

                    if (
                        url.origin !== window.location.origin ||
                        url.pathname !== window.location.pathname ||
                        !token
                    ) {
                        throw new Error("Invalid QR code.");
                    }

                    await stopScanner();

                    await verifyPass(token);

                } catch (error) {

                    showMessage(
                        element("guardResult"),
                        error.message || "Invalid QR code.",
                        "rejected"
                    );

                }

            },

            () => {}

        );

    } catch (error) {

        console.error(error);

        scanner = null;

        showMessage(
            element("guardResult"),
            "Camera unavailable. Check browser permissions and HTTPS.",
            "rejected"
        );

    }

}

async function stopScanner() {

    if (!scanner) return;

    try {

        if (scanner.isScanning) {
            await scanner.stop();
        }

        scanner.clear();

    } catch (error) {

        console.error(error);

    } finally {

        scanner = null;

    }

}


// ==========================================
// QR LINK VERIFICATION
// ==========================================

const urlParams = new URLSearchParams(window.location.search);

const verificationToken = urlParams.get("verify");

if (verificationToken) {

    showSection("guardSection");

    verifyPass(verificationToken);

}


// ==========================================
// INITIAL SETUP
// ==========================================

const today = new Date();

const localToday = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
].join("-");

element("returnDate").min = localToday;

console.log("SmartOutpass JavaScript loaded successfully.");