// IMPORTS MUST BE FIRST (no code above this)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, getDocs, doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// Auth Protection
if (localStorage.getItem("admin") !== "true") {
  window.location.href = "login.html";
}

console.log("Admin JS loaded");

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let currentFilter = 'all';
let chartInstance = null;

document.addEventListener("DOMContentLoaded", () => {

  const container = document.getElementById("complaintsContainer");
  const totalCountEl = document.getElementById("totalCount");
  const pendingCountEl = document.getElementById("pendingCount");
  const resolvedCountEl = document.getElementById("resolvedCount");

  if (!container) {
    console.error("Container not found ❌");
    return;
  }

  window.filterComplaints = (filterType) => {
    currentFilter = filterType;
    
    // Update active button state
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.classList.remove('active');
    });
    event.target.classList.add('active');

    loadComplaints();
  };

  async function loadComplaints() {
    try {
      const querySnapshot = await getDocs(collection(db, "complaints"));

      container.innerHTML = "";
      
      let total = 0, pending = 0, resolved = 0;

      querySnapshot.forEach((documentSnapshot) => {
        total++;
        if (documentSnapshot.data().status === "pending") pending++;
        else resolved++;
      });
      
      if(totalCountEl) totalCountEl.innerText = total;
      if(pendingCountEl) pendingCountEl.innerText = pending;
      if(resolvedCountEl) resolvedCountEl.innerText = resolved;

      // Draw chart
      const ctx = document.getElementById('chart');
      if (ctx) {
        if (chartInstance) {
          chartInstance.destroy();
        }
        
        Chart.defaults.color = '#fff';
        chartInstance = new Chart(ctx, {
          type: 'doughnut',
          data: {
            labels: ['Pending', 'Resolved'],
            datasets: [{
              data: [pending, resolved],
              backgroundColor: ['#ff6b6b', '#2ecc71'],
              borderColor: ['rgba(255,255,255,0.2)', 'rgba(255,255,255,0.2)'],
              borderWidth: 2
            }]
          },
          options: {
            responsive: true,
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: 'white' }
              }
            }
          }
        });
      }

      if (querySnapshot.empty) {
        container.innerHTML = "<p style='color:white; margin-top:40px;'>No complaints found.</p>";
        return;
      }

      let displayCount = 0;

      querySnapshot.forEach((documentSnapshot) => {
        const data = documentSnapshot.data();
        
        if (currentFilter !== 'all' && data.status !== currentFilter) {
          return;
        }

        displayCount++;

        const card = document.createElement("div");
        card.classList.add("card", "fade-in");

        card.innerHTML = `
          <h3>${data.name || "Anonymous"}</h3>
          <p><strong>Category:</strong> <span style="text-transform: capitalize;">${data.category}</span></p>
          <p style="margin: 10px 0;">"${data.message}"</p>
          <p>Status: 
            <span class="status-badge ${data.status === "pending" ? "status-pending" : "status-resolved"}">
              ${data.status}
            </span>
          </p>
          ${data.status === 'pending' ? '<button class="resolve-btn">Mark Resolved</button>' : ''}
        `;

        if (data.status === 'pending') {
          const btn = card.querySelector(".resolve-btn");
          btn.addEventListener("click", async () => {
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Resolving...';
            btn.disabled = true;
            try {
              await updateDoc(doc(db, "complaints", documentSnapshot.id), {
                status: "resolved"
              });
              loadComplaints(); 
            } catch(error) {
              console.error("Error updating document:", error);
              btn.innerHTML = 'Error ❌';
            }
          });
        }

        container.appendChild(card);
      });
      
      if (displayCount === 0) {
         container.innerHTML = `<p style='color:white; margin-top:40px; font-size:1.2rem; opacity: 0.8;'>No ${currentFilter} complaints found.</p>`;
      }

    } catch (error) {
      console.error("Error loading complaints:", error);
      container.innerHTML = "<p style='color:red;'>Error loading data ❌</p>";
    }
  }

  loadComplaints();
});
