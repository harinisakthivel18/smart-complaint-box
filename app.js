import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, doc, updateDoc, serverTimestamp, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const ADMIN_EMAIL = "harinisakthivel2005@gmail.com";
let currentAdminFilter = 'all';

let userChartInstance = null;
let adminChartInstance = null;

// Helper to render Chart.js
const renderChart = (ctxId, instance, dataCounts) => {
    const ctx = document.getElementById(ctxId);
    if (!ctx) return instance;
    if (instance) instance.destroy();
    
    return new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Food', 'Cleaning', 'Water', 'Other'],
            datasets: [{
                data: [dataCounts.Food || 0, dataCounts.Cleaning || 0, dataCounts.Water || 0, dataCounts.Other || 0],
                backgroundColor: ['#f43f5e', '#3b82f6', '#06b6d4', '#8b5cf6'],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { font: { family: 'Poppins' } } }
            }
        }
    });
};

document.addEventListener('DOMContentLoaded', () => {
    
    // Auto Login Check
    onAuthStateChanged(auth, (user) => {
        if(user){
            console.log("Logged in:", user.email);
            document.getElementById("loginSection").style.display = "none";
            document.getElementById("dashboardSection").style.display = "block";
            document.getElementById("adminSection").style.display = "none";
            
            if (user.email === ADMIN_EMAIL) {
                document.getElementById("adminBtn").style.display = "block";
            } else {
                document.getElementById("adminBtn").style.display = "none";
            }

            // Load user complaints on login
            window.loadUserComplaints();
        } else {
            document.getElementById("loginSection").style.display = "block";
            document.getElementById("dashboardSection").style.display = "none";
            document.getElementById("adminSection").style.display = "none";
        }
    });

    // Signup
    window.signup = () => {
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        if (!email || !password) return alert("Please enter email and password!");
        createUserWithEmailAndPassword(auth, email, password)
            .then(() => alert("Account created ✅"))
            .catch(err => alert(err.message));
    };

    // Login
    window.login = () => {
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;
        if (!email || !password) return alert("Please enter email and password!");
        signInWithEmailAndPassword(auth, email, password)
            .catch(err => alert(err.message));
    };

    // Logout
    window.logout = () => {
        signOut(auth).then(() => {
            window.location.reload();
        });
    };

    // Navigation
    window.showAdmin = () => {
        document.getElementById("dashboardSection").style.display = "none";
        document.getElementById("adminSection").style.display = "block";
        window.loadAdminComplaints();
    };

    window.goBackToDashboard = () => {
        document.getElementById("adminSection").style.display = "none";
        document.getElementById("dashboardSection").style.display = "block";
        window.loadUserComplaints();
    };

    window.showSection = (sectionId, tabId) => {
        document.getElementById("formSection").style.display = "none";
        document.getElementById("listSection").style.display = "none";
        
        document.getElementById("tabForm").classList.remove('active');
        document.getElementById("tabList").classList.remove('active');

        document.getElementById(sectionId).style.display = "block";
        document.getElementById(tabId).classList.add('active');

        if (sectionId === 'listSection') {
            window.loadUserComplaints();
        }
    };

    // Form Submission
    const form = document.getElementById('complaintForm');
    const toast = document.getElementById('toast');
    const submitBtn = document.querySelector('#complaintForm .btn');

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const name = document.getElementById("name").value;
            const category = document.getElementById("category").value;
            const message = document.getElementById("message").value;
            const userEmail = auth.currentUser ? auth.currentUser.email : "anonymous";

            if (!message) return;

            const originalText = submitBtn.innerText;
            submitBtn.innerText = 'Submitting...';
            submitBtn.disabled = true;

            try {
                await addDoc(collection(db, "complaints"), {
                    name,
                    category,
                    message,
                    userEmail: userEmail,
                    status: "pending",
                    timestamp: serverTimestamp()
                });

                toast.classList.add('show');
                form.reset();
                setTimeout(() => toast.classList.remove('show'), 3000);

                // Reload user's complaints and switch to list tab
                window.loadUserComplaints();
                window.showSection('listSection', 'tabList');
            } catch (error) {
                console.error(error);
                alert("Error submitting complaint ❌");
            } finally {
                submitBtn.innerText = originalText;
                submitBtn.disabled = false;
            }
        });
    }

    // Time Ago Formatter
    const timeAgo = (date) => {
        if (!date) return "Just now";
        const seconds = Math.floor((new Date() - date) / 1000);
        let interval = seconds / 31536000;
        if (interval > 1) return Math.floor(interval) + " years ago";
        interval = seconds / 2592000;
        if (interval > 1) return Math.floor(interval) + " months ago";
        interval = seconds / 86400;
        if (interval > 1) return Math.floor(interval) + " days ago";
        interval = seconds / 3600;
        if (interval > 1) return Math.floor(interval) + " hours ago";
        interval = seconds / 60;
        if (interval > 1) return Math.floor(interval) + " minutes ago";
        return "Just now"; 
    };

    const emptyStateHTML = `
        <div class="empty-state card" style="background: transparent; box-shadow: none;">
            <p style="color: white; font-size: 16px;">No complaints yet 👀</p>
            <small style="color: rgba(255,255,255,0.7);">Raise your first complaint</small>
        </div>
    `;
    const loadingStateHTML = `<div class="spinner"></div>`;

    let userUnsub = null;

    // Load User Complaints
    window.loadUserComplaints = () => {
        const container = document.getElementById("myComplaintsContainer");
        if (!container || !auth.currentUser) return;
        
        if (userUnsub) userUnsub(); // unsubscribe previous listener
        
        container.innerHTML = loadingStateHTML;
        
        const q = query(collection(db, "complaints"), where("userEmail", "==", auth.currentUser.email));
        userUnsub = onSnapshot(q, (querySnapshot) => {
            let uTotal = 0, uPending = 0, uResolved = 0;
            let categoryCounts = { Food: 0, Cleaning: 0, Water: 0, Other: 0 };

            if (querySnapshot.empty) {
                container.innerHTML = emptyStateHTML;
                document.getElementById('userTotalCount').innerText = uTotal;
                document.getElementById('userPendingCount').innerText = uPending;
                document.getElementById('userResolvedCount').innerText = uResolved;
                document.getElementById('userChartCard').style.display = 'none';
                return;
            }

            let complaints = [];
            querySnapshot.forEach(doc => {
                const data = doc.data();
                complaints.push({ id: doc.id, ...data });
                uTotal++;
                if (data.status === "pending") uPending++;
                else uResolved++;
                
                if(data.category) {
                    categoryCounts[data.category] = (categoryCounts[data.category] || 0) + 1;
                }
            });
            
            document.getElementById('userChartCard').style.display = 'block';
            userChartInstance = renderChart('userChart', userChartInstance, categoryCounts);

            document.getElementById('userTotalCount').innerText = uTotal;
            document.getElementById('userPendingCount').innerText = uPending;
            document.getElementById('userResolvedCount').innerText = uResolved;

            // Sort descending by timestamp
            complaints.sort((a, b) => {
                const tA = a.timestamp ? a.timestamp.toMillis() : Date.now();
                const tB = b.timestamp ? b.timestamp.toMillis() : Date.now();
                return tB - tA;
            });

            container.innerHTML = "";
            complaints.forEach(data => {
                const date = data.timestamp ? data.timestamp.toDate() : new Date();
                container.innerHTML += `
                    <div class="card complaint-card">
                      <h3>${data.category}</h3>
                      <p>${data.message}</p>
                      <div class="complaint-meta">
                        <span class="status ${data.status === "pending" ? "pending" : "resolved"}">
                          ${data.status}
                        </span>
                        <span class="time-ago">${timeAgo(date)}</span>
                      </div>
                    </div>
                `;
            });
        }, (error) => {
            console.error(error);
            container.innerHTML = "<p style='color:white;text-align:center;'>Error loading complaints.</p>";
        });
    };

    // Search User Complaints
    window.searchUserComplaints = () => {
        const searchText = document.getElementById("userSearchBar").value.toLowerCase();
        const cards = document.querySelectorAll("#myComplaintsContainer .complaint-card");
        
        cards.forEach(card => {
            const text = card.innerText.toLowerCase();
            if(text.includes(searchText)) {
                card.style.display = "block";
            } else {
                card.style.display = "none";
            }
        });
    };

    // Admin Filter Logic
    window.filterAdminComplaints = (filterType) => {
        currentAdminFilter = filterType;
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        event.target.classList.add('active');
        window.loadAdminComplaints();
    };

    // Search Filtering
    window.searchComplaints = () => {
        const searchText = document.getElementById("searchBar").value.toLowerCase();
        const cards = document.querySelectorAll("#adminComplaintsContainer .complaint-card");
        
        cards.forEach(card => {
            const text = card.innerText.toLowerCase();
            if(text.includes(searchText)) {
                card.style.display = "block";
            } else {
                card.style.display = "none";
            }
        });
    };

    let adminUnsub = null;

    // Load Admin Complaints
    window.loadAdminComplaints = () => {
        const container = document.getElementById("adminComplaintsContainer");
        if (!container) return;

        if (adminUnsub) adminUnsub(); // unsubscribe previous listener

        adminUnsub = onSnapshot(collection(db, "complaints"), (querySnapshot) => {
            let total = 0, pending = 0, resolved = 0;
            let complaints = [];
            let categoryCounts = { Food: 0, Cleaning: 0, Water: 0, Other: 0 };

            querySnapshot.forEach((doc) => {
                const data = doc.data();
                total++;
                if (data.status === "pending") pending++;
                else resolved++;
                
                if(data.category) {
                    categoryCounts[data.category] = (categoryCounts[data.category] || 0) + 1;
                }
                
                complaints.push({ id: doc.id, ...data });
            });
            
            // Render Graph
            adminChartInstance = renderChart('adminChart', adminChartInstance, categoryCounts);
            
            document.getElementById("totalCount").innerText = total;
            document.getElementById("pendingCount").innerText = pending;
            document.getElementById("resolvedCount").innerText = resolved;

            if (complaints.length === 0) {
                container.innerHTML = emptyStateHTML;
                return;
            }

            // Sort by latest
            complaints.sort((a, b) => {
                const tA = a.timestamp ? a.timestamp.toMillis() : Date.now();
                const tB = b.timestamp ? b.timestamp.toMillis() : Date.now();
                return tB - tA;
            });

            container.innerHTML = "";
            let displayCount = 0;

            complaints.forEach((data) => {
                if (currentAdminFilter !== 'all' && data.status !== currentAdminFilter) return;

                displayCount++;
                const card = document.createElement("div");
                card.classList.add("card", "complaint-card");

                const date = data.timestamp ? data.timestamp.toDate() : new Date();

                card.innerHTML = `
                    <h3>${data.name || "Anonymous"} <span style="font-size:12px; font-weight:normal; color:#888;">(${data.category})</span></h3>
                    <p style="margin-bottom: 5px;">${data.message}</p>
                    <p style="font-size: 11px; color:#aaa; margin-bottom: 10px;">By: ${data.userEmail || 'Unknown'}</p>
                    <div class="complaint-meta">
                        <span class="status ${data.status === "pending" ? "pending" : "resolved"}">
                            ${data.status}
                        </span>
                        <span class="time-ago">${timeAgo(date)}</span>
                    </div>
                    ${data.status === 'pending' ? '<button class="btn resolve-btn" style="margin-top: 10px; padding: 8px;">Mark Resolved</button>' : ''}
                `;

                if (data.status === 'pending') {
                    const btn = card.querySelector(".resolve-btn");
                    btn.addEventListener("click", async () => {
                        btn.innerText = 'Resolving...';
                        btn.disabled = true;
                        try {
                            await updateDoc(doc(db, "complaints", data.id), { status: "resolved" });
                            // onSnapshot auto-updates UI!
                        } catch(error) {
                            console.error("Error updating document:", error);
                            btn.innerText = 'Error';
                        }
                    });
                }
                container.appendChild(card);
            });
            
            if (displayCount === 0) {
                container.innerHTML = `<div class="empty-state card" style="background: transparent; box-shadow: none;"><p style="color: white;">No ${currentAdminFilter} complaints.</p></div>`;
            }
            
            // Re-apply search filter if there's text
            window.searchComplaints();

        }, (error) => {
            console.error("Error loading admin complaints:", error);
            container.innerHTML = "<p style='text-align:center; color:white;'>Error loading data</p>";
        });
    };
});
