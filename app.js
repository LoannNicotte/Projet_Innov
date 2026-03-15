const STORAGE_KEY = "neuroscan-ai-patients";
const APP_VERSION = "2026.03.15-6";

const state = {
  patients: [],
  activePatientId: null,
  activeAiPatientId: null,
  selectedExamId: null,
  query: "",
  storageMode: "local"
};

function buildPlaceholderImage(label, tone) {
  const bg = tone === "ok" ? "E8F7EE" : "E6F2FF";
  const text = String(label || "IRM").replaceAll("&", "et").replaceAll("<", "").replaceAll(">", "");
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='900' height='550'>
      <rect width='100%' height='100%' fill='#${bg}' />
      <rect x='32' y='32' width='836' height='486' rx='16' fill='white' stroke='#A9C2D7' stroke-width='2'/>
      <circle cx='210' cy='270' r='95' fill='#D6E8F8'/>
      <rect x='360' y='170' width='350' height='30' rx='8' fill='#C4DBEE'/>
      <rect x='360' y='224' width='240' height='22' rx='8' fill='#D8E8F5'/>
      <rect x='360' y='262' width='290' height='22' rx='8' fill='#D8E8F5'/>
      <text x='450' y='98' text-anchor='middle' font-family='Segoe UI, sans-serif' font-size='32' fill='#1F2933'>${text}</text>
      <text x='450' y='478' text-anchor='middle' font-family='Segoe UI, sans-serif' font-size='18' fill='#4A6378'>Apercu IRM de demonstration</text>
    </svg>`
  )}`;
}

const demoPatients = [
  {
    id: "patient-demo-1",
    fullName: "Marie Dupont",
    birthDate: "1979-04-02",
    dossierRef: "NS-2026-0001",
    diagnosis: "Gliome frontal",
    createdAt: "2026-03-12T11:00:00.000Z",
    exams: [
      {
        id: "exam-demo-1",
        createdAt: "2026-03-13T09:10:00.000Z",
        baseline: {
          date: "2026-03-01",
          imageLabel: "IRM T1 initiale",
          imageUrl: buildPlaceholderImage("IRM Base", "base"),
          comment: "Volume lesionnel marque",
          lesionVolumeMm3: 1100
        },
        ai: {
          status: "done",
          progress: 100,
          processedAt: "2026-03-13T10:22:00.000Z",
          score: 0.89,
          lesionVolumeMm3: 850,
          imageUrl: buildPlaceholderImage("IRM Traitee IA", "ok"),
          summary: "Regression de la zone suspecte",
          insights: [
            "Baisse du volume lesionnel de 22.73%",
            "Aucune extension vers zone critique detectee",
            "Densite du signal en regression"
          ]
        }
      }
    ]
  }
];

function createId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getPatients() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function getPatientsFromApi() {
  const response = await fetch("/api/patients", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("API indisponible");
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

function savePatientsLocal(patients) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
}

async function savePatientsApi(patients) {
  const response = await fetch("/api/patients", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(patients)
  });

  if (!response.ok) {
    throw new Error("Echec sauvegarde API");
  }
}

async function uploadImageApi(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/upload", {
    method: "POST",
    body: formData
  });

  if (!response.ok) {
    throw new Error("Echec upload image");
  }

  const payload = await response.json();
  return String(payload.url || "");
}

function savePatients(patients) {
  if (state.storageMode === "api") {
    savePatientsApi(patients).catch(() => {
      state.storageMode = "local";
      savePatientsLocal(patients);
    });
    return;
  }

  savePatientsLocal(patients);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Erreur lecture fichier"));
    reader.readAsDataURL(file);
  });
}

function createAiOverlayImage(sourceUrl) {
  return new Promise((resolve) => {
    if (!sourceUrl) {
      resolve(buildPlaceholderImage("IRM Traitee IA", "ok"));
      return;
    }

    const img = new Image();

    if (/^https?:\/\//i.test(sourceUrl)) {
      img.crossOrigin = "anonymous";
    }

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const width = img.naturalWidth || 900;
        const height = img.naturalHeight || 550;
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(buildPlaceholderImage("IRM Traitee IA", "ok"));
          return;
        }

        ctx.filter = "grayscale(100%)";
        ctx.drawImage(img, 0, 0, width, height);
        ctx.filter = "none";

        ctx.fillStyle = "rgba(20, 30, 40, 0.35)";
        ctx.fillRect(0, 0, width, height);

        const badgeWidth = Math.max(180, Math.round(width * 0.24));
        const badgeHeight = Math.max(62, Math.round(height * 0.12));
        const margin = Math.max(16, Math.round(width * 0.02));

        ctx.fillStyle = "rgba(11, 95, 168, 0.92)";
        ctx.fillRect(margin, margin, badgeWidth, badgeHeight);

        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.max(28, Math.round(height * 0.07))}px Segoe UI`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("AI", margin + badgeWidth / 2, margin + badgeHeight / 2);

        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(buildPlaceholderImage("IRM Traitee IA", "ok"));
      }
    };

    img.onerror = () => {
      resolve(buildPlaceholderImage("IRM Traitee IA", "ok"));
    };

    img.src = sourceUrl;
  });
}

function normalizePatients(patients) {
  return patients.map((patient) => {
    let exams = [];

    if (Array.isArray(patient.exams)) {
      exams = patient.exams;
    } else if (Array.isArray(patient.followUps)) {
      exams = patient.followUps.map((f) => {
        const hasOldPostAi = Boolean(f.postAi && (f.postAi.lesionVolumeMm3 || f.postAi.imageUrl || f.aiScore));
        return {
          id: f.id || createId("exam"),
          createdAt: f.createdAt || new Date().toISOString(),
          baseline: {
            date: f.baseline?.date || "",
            imageLabel: f.baseline?.imageLabel || "IRM de base",
            imageUrl:
              f.baseline?.imageUrl || buildPlaceholderImage(f.baseline?.imageLabel || "IRM Base", "base"),
            comment: f.baseline?.comment || "",
            lesionVolumeMm3: Number(f.baseline?.lesionVolumeMm3 || 0)
          },
          ai: {
            status: hasOldPostAi ? "done" : "pending",
            progress: hasOldPostAi ? 100 : 0,
            processedAt: hasOldPostAi ? f.createdAt || new Date().toISOString() : null,
            score: Number(f.aiScore || 0) || null,
            lesionVolumeMm3: Number(f.postAi?.lesionVolumeMm3 || 0) || null,
            imageUrl: f.postAi?.imageUrl || (hasOldPostAi ? buildPlaceholderImage("IRM Traitee IA", "ok") : ""),
            summary: hasOldPostAi ? "Migration ancien format vers traitement IA" : "",
            insights: Array.isArray(f.aiInsights) ? f.aiInsights : []
          }
        };
      });
    }

    exams = exams.map((exam) => ({
      ...exam,
      baseline: {
        ...exam.baseline,
        imageLabel: exam.baseline?.imageLabel || "IRM de base",
        imageUrl: exam.baseline?.imageUrl || buildPlaceholderImage("IRM Base", "base"),
        lesionVolumeMm3: Number(exam.baseline?.lesionVolumeMm3 || 0)
      },
      ai: {
        status: exam.ai?.status || "pending",
        progress: Number(exam.ai?.progress || 0),
        processedAt: exam.ai?.processedAt || null,
        score: typeof exam.ai?.score === "number" ? exam.ai.score : null,
        lesionVolumeMm3: typeof exam.ai?.lesionVolumeMm3 === "number" ? exam.ai.lesionVolumeMm3 : null,
        imageUrl: exam.ai?.imageUrl || "",
        summary: exam.ai?.summary || "",
        insights: Array.isArray(exam.ai?.insights) ? exam.ai.insights : []
      }
    }));

    return {
      ...patient,
      exams
    };
  });
}

function showView(viewId) {
  ["view-dashboard", "view-new", "view-patient", "view-ai"].forEach((id) => {
    const el = document.getElementById(id);
    el.classList.toggle("hidden", id !== viewId);
  });
}

function createImageModal() {
  if (document.getElementById("image-modal")) return;

  const wrapper = document.createElement("div");
  wrapper.id = "image-modal";
  wrapper.className = "image-modal hidden";
  wrapper.innerHTML = `
    <div class="image-modal-backdrop" data-close="true"></div>
    <div class="image-modal-panel">
      <button id="close-image-modal" class="danger-button" type="button">Fermer</button>
      <img id="image-modal-preview" alt="IRM" />
    </div>
  `;

  document.body.appendChild(wrapper);
  wrapper.addEventListener("click", (event) => {
    if (event.target.dataset.close === "true" || event.target.id === "close-image-modal") {
      wrapper.classList.add("hidden");
    }
  });
}

function openImageModal(url, fallbackLabel) {
  createImageModal();
  const modal = document.getElementById("image-modal");
  const preview = document.getElementById("image-modal-preview");
  preview.onerror = () => {
    preview.onerror = null;
    preview.src = buildPlaceholderImage(fallbackLabel || "IRM indisponible", "base");
  };
  preview.src = url || buildPlaceholderImage(fallbackLabel || "IRM indisponible", "base");
  modal.classList.remove("hidden");
}

function attachImageFallbackHandlers(root) {
  root.querySelectorAll("img[data-fallback-label]").forEach((img) => {
    img.onerror = () => {
      img.onerror = null;
      img.src = buildPlaceholderImage(img.dataset.fallbackLabel || "IRM indisponible", "base");
    };
  });
}

function statusLabel(status) {
  if (status === "done") return "Traite";
  if (status === "processing") return "En cours";
  return "En attente";
}

function statusClass(status) {
  if (status === "done") return "done";
  if (status === "processing") return "processing";
  return "pending";
}

function persist() {
  savePatients(state.patients);
}

function getPatientById(id) {
  return state.patients.find((p) => p.id === id);
}

function getExamById(patient, examId) {
  return patient.exams.find((exam) => exam.id === examId);
}

function renderDashboard() {
  const container = document.getElementById("view-dashboard");
  const filtered = state.patients.filter((patient) => {
    const q = state.query.toLowerCase();
    return (
      patient.fullName.toLowerCase().includes(q) ||
      patient.dossierRef.toLowerCase().includes(q) ||
      patient.diagnosis.toLowerCase().includes(q)
    );
  });

  const totalExams = state.patients.reduce((acc, p) => acc + p.exams.length, 0);
  const totalAiDone = state.patients.reduce(
    (acc, p) => acc + p.exams.filter((exam) => exam.ai.status === "done").length,
    0
  );
  const aiCoverage = totalExams ? Math.round((totalAiDone / totalExams) * 100) : 0;

  container.innerHTML = `
    <section class="grid" style="gap: 1.2rem">
      <div class="grid grid-3">
        <article class="card kpi"><p class="overline">Dossiers actifs</p><strong>${state.patients.length}</strong></article>
        <article class="card kpi"><p class="overline">IRM enregistrees</p><strong>${totalExams}</strong></article>
        <article class="card kpi"><p class="overline">Traitements IA faits</p><strong>${aiCoverage}%</strong></article>
      </div>
      <article class="card">
        <div class="section-title">
          <h2>Patients</h2>
          <button id="go-new-inline" class="text-link" type="button">Ajouter un dossier</button>
        </div>
        <input id="search-input" placeholder="Rechercher par nom, reference, diagnostic" value="${esc(state.query)}" />
      </article>
      <div class="patient-list">
        ${filtered.length
          ? filtered
              .map(
                (patient) => `
            <article class="card patient-card">
              <div>
                <p class="overline">Dossier ${esc(patient.dossierRef)}</p>
                <h3>${esc(patient.fullName)}</h3>
                <p>${esc(patient.diagnosis)}</p>
              </div>
              <div class="patient-card-footer">
                <span>${patient.exams.length} IRM</span>
                <div class="row-actions">
                  <button class="text-link open-patient" data-id="${esc(patient.id)}" type="button">Ouvrir dossier</button>
                  <button class="text-link open-ai" data-id="${esc(patient.id)}" type="button">Traitements IA</button>
                  <button class="danger-link delete-patient" data-id="${esc(patient.id)}" type="button">Retirer</button>
                </div>
              </div>
            </article>
          `
              )
              .join("")
          : "<p class='empty'>Aucun dossier ne correspond a la recherche.</p>"}
      </div>
    </section>
  `;

  container.querySelector("#search-input").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderDashboard();
  });

  container.querySelector("#go-new-inline").addEventListener("click", () => {
    renderNewPatientForm();
    showView("view-new");
  });

  container.querySelectorAll(".open-patient").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activePatientId = btn.dataset.id;
      renderPatientDetail();
      showView("view-patient");
    });
  });

  container.querySelectorAll(".open-ai").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeAiPatientId = btn.dataset.id;
      state.selectedExamId = null;
      renderAiWorkspace();
      showView("view-ai");
    });
  });

  container.querySelectorAll(".delete-patient").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!window.confirm("Supprimer ce dossier patient et toutes ses IRM ?")) return;
      state.patients = state.patients.filter((p) => p.id !== btn.dataset.id);
      persist();
      renderDashboard();
    });
  });
}

function renderNewPatientForm() {
  const container = document.getElementById("view-new");

  container.innerHTML = `
    <section class="grid" style="gap: 1rem">
      <p class="overline">NeuroScan AI</p>
      <form id="new-patient-form" class="card form-grid">
        <h2>Nouveau dossier patient</h2>
        <label>Nom complet<input required name="fullName" placeholder="Ex: Marie Dupont" /></label>
        <label>Date de naissance<input required type="date" name="birthDate" /></label>
        <label>Reference dossier<input required name="dossierRef" placeholder="NS-2026-0002" /></label>
        <label>Diagnostic<textarea required rows="3" name="diagnosis" placeholder="Type de lesion ou contexte clinique"></textarea></label>
        <div class="row-actions">
          <button class="primary" type="submit">Creer le dossier</button>
          <button id="cancel-new-patient" class="ghost-button" type="button">Annuler</button>
        </div>
      </form>
    </section>
  `;

  container.querySelector("#cancel-new-patient").addEventListener("click", () => {
    renderDashboard();
    showView("view-dashboard");
  });

  container.querySelector("#new-patient-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const dossierRef = String(form.get("dossierRef") || "").trim();
    const exists = state.patients.some((patient) => patient.dossierRef.toLowerCase() === dossierRef.toLowerCase());

    if (exists) {
      window.alert("Cette reference dossier existe deja.");
      return;
    }

    const patient = {
      id: createId("patient"),
      createdAt: new Date().toISOString(),
      fullName: String(form.get("fullName") || "").trim(),
      birthDate: String(form.get("birthDate") || "").trim(),
      dossierRef,
      diagnosis: String(form.get("diagnosis") || "").trim(),
      exams: []
    };

    state.patients = [patient, ...state.patients];
    persist();
    state.activePatientId = patient.id;
    renderPatientDetail();
    showView("view-patient");
  });
}

function renderPatientDetail() {
  const container = document.getElementById("view-patient");
  const patient = getPatientById(state.activePatientId);

  if (!patient) {
    container.innerHTML = "<p class='empty'>Patient introuvable.</p>";
    return;
  }

  container.innerHTML = `
    <section class="grid" style="gap: 1rem">
      <article class="card">
        <div class="section-title">
          <div>
            <p class="overline">Dossier ${esc(patient.dossierRef)}</p>
            <h2>${esc(patient.fullName)}</h2>
          </div>
          <div class="row-actions">
            <button id="back-dashboard" class="ghost-button" type="button">Retour dashboard</button>
            <button id="go-ai-from-patient" class="secondary-button" type="button">Aller aux traitements IA</button>
            <button id="delete-patient-detail" class="danger-button" type="button">Retirer le dossier</button>
          </div>
        </div>
        <p>Date de naissance: ${esc(patient.birthDate)}</p>
        <p>Diagnostic: ${esc(patient.diagnosis)}</p>
      </article>

      <form id="new-exam-form" class="card form-grid">
        <h3>Ajouter une IRM de base (sans traitement IA)</h3>
        <p class="form-hint">Le traitement IA se lance depuis l'onglet "Traitements IA". Ajout d'image uniquement par fichier local.</p>
        <div class="two-col">
          <fieldset>
            <legend>IRM de base</legend>
            <label>Date<input required type="date" name="baselineDate" /></label>
            <label>Intitule<input required name="baselineLabel" placeholder="IRM T1 / T2 / FLAIR" /></label>
            <label>Fichier image IRM (optionnel)<input type="file" name="baselineImageFile" accept="image/*" /></label>
            <label>Commentaire<textarea rows="2" required name="baselineComment"></textarea></label>
            <label>Volume lesionnel (mm3)<input required type="number" min="1" name="baselineVolume" /></label>
          </fieldset>
        </div>
        <div class="row-actions">
          <button class="primary" type="submit">Ajouter IRM</button>
        </div>
      </form>

      <article class="card">
        <div class="section-title">
          <h3>IRM du dossier</h3>
          <span>${patient.exams.length} ligne(s)</span>
        </div>
        <table class="ai-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Intitule</th>
              <th>Statut IA</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${patient.exams.length
              ? patient.exams
                  .map(
                    (exam) => `
              <tr>
                <td>${esc(exam.baseline.date)}</td>
                <td>${esc(exam.baseline.imageLabel)}</td>
                <td>
                  <span class="status-chip ${statusClass(exam.ai.status)}">${statusLabel(exam.ai.status)}${
                      exam.ai.status === "processing" ? ` (${exam.ai.progress}%)` : ""
                    }</span>
                </td>
                <td>
                  <div class="row-actions">
                    <button class="text-link open-ai-exam" data-id="${esc(exam.id)}" type="button">Traiter IA</button>
                    <button class="text-link preview-base" data-url="${esc(exam.baseline.imageUrl)}" data-label="${esc(exam.baseline.imageLabel)}" type="button">Voir IRM</button>
                    <button class="danger-link delete-exam" data-id="${esc(exam.id)}" type="button">Retirer</button>
                  </div>
                </td>
              </tr>
            `
                  )
                  .join("")
              : "<tr><td colspan='4' class='empty'>Aucune IRM dans ce dossier.</td></tr>"}
          </tbody>
        </table>
      </article>
    </section>
  `;

  container.querySelector("#back-dashboard").addEventListener("click", () => {
    renderDashboard();
    showView("view-dashboard");
  });

  container.querySelector("#go-ai-from-patient").addEventListener("click", () => {
    state.activeAiPatientId = patient.id;
    state.selectedExamId = null;
    renderAiWorkspace();
    showView("view-ai");
  });

  container.querySelector("#delete-patient-detail").addEventListener("click", () => {
    if (!window.confirm("Supprimer ce dossier patient et toutes ses IRM ?")) return;
    state.patients = state.patients.filter((item) => item.id !== patient.id);
    state.activePatientId = null;
    persist();
    renderDashboard();
    showView("view-dashboard");
  });

  container.querySelectorAll(".preview-base").forEach((btn) => {
    btn.addEventListener("click", () => {
      openImageModal(btn.dataset.url, btn.dataset.label);
    });
  });

  container.querySelectorAll(".open-ai-exam").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeAiPatientId = patient.id;
      state.selectedExamId = btn.dataset.id;
      renderAiWorkspace();
      showView("view-ai");
    });
  });

  container.querySelectorAll(".delete-exam").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!window.confirm("Retirer cette IRM ?")) return;
      patient.exams = patient.exams.filter((exam) => exam.id !== btn.dataset.id);
      persist();
      renderPatientDetail();
    });
  });

  container.querySelector("#new-exam-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const baselineFile = form.get("baselineImageFile");
    let baselineImageUrl = "";

    try {
      if (baselineFile instanceof File && baselineFile.size > 0) {
        baselineImageUrl =
          state.storageMode === "api" ? await uploadImageApi(baselineFile) : await fileToDataUrl(baselineFile);
      }
    } catch {
      window.alert("Impossible de lire le fichier IRM.");
      return;
    }

    const baselineLabel = String(form.get("baselineLabel") || "IRM de base");

    if (!baselineImageUrl) {
      baselineImageUrl = buildPlaceholderImage(baselineLabel, "base");
    }

    const exam = {
      id: createId("exam"),
      createdAt: new Date().toISOString(),
      baseline: {
        date: String(form.get("baselineDate") || ""),
        imageLabel: baselineLabel,
        imageUrl: baselineImageUrl,
        comment: String(form.get("baselineComment") || ""),
        lesionVolumeMm3: Number(form.get("baselineVolume") || 0)
      },
      ai: {
        status: "pending",
        progress: 0,
        processedAt: null,
        score: null,
        lesionVolumeMm3: null,
        imageUrl: "",
        summary: "",
        insights: []
      }
    };

    patient.exams.unshift(exam);
    persist();
    renderPatientDetail();
  });

  attachImageFallbackHandlers(container);
}

function runAiProcessing(patientId, examId) {
  const patient = getPatientById(patientId);
  if (!patient) return;
  const exam = getExamById(patient, examId);
  if (!exam || exam.ai.status === "processing") return;

  exam.ai.status = "processing";
  exam.ai.progress = 0;
  exam.ai.summary = "Traitement IA en cours...";
  persist();
  renderAiWorkspace();

  const timer = setInterval(() => {
    const currentPatient = getPatientById(patientId);
    if (!currentPatient) {
      clearInterval(timer);
      return;
    }

    const currentExam = getExamById(currentPatient, examId);
    if (!currentExam) {
      clearInterval(timer);
      return;
    }

    currentExam.ai.progress = Math.min(100, currentExam.ai.progress + Math.floor(Math.random() * 24) + 10);

    if (currentExam.ai.progress >= 100) {
      clearInterval(timer);

      (async () => {
        const baselineVolume = Number(currentExam.baseline.lesionVolumeMm3 || 1);
        const factor = 0.68 + Math.random() * 0.55;
        const aiVolume = Math.max(1, Math.round(baselineVolume * factor));
        const variation = Number((((aiVolume - baselineVolume) / baselineVolume) * 100).toFixed(2));
        const score = Number((0.63 + Math.random() * 0.35).toFixed(2));
        const aiImage = await createAiOverlayImage(currentExam.baseline.imageUrl);

        currentExam.ai.status = "done";
        currentExam.ai.progress = 100;
        currentExam.ai.processedAt = new Date().toISOString();
        currentExam.ai.score = score;
        currentExam.ai.lesionVolumeMm3 = aiVolume;
        currentExam.ai.imageUrl = aiImage;
        currentExam.ai.summary = variation <= 0 ? "Regression detectee" : "Progression detectee";
        currentExam.ai.insights = [
          `Variation du volume: ${variation}%`,
          `Volume de base: ${baselineVolume} mm3`,
          `Volume apres IA: ${aiVolume} mm3`,
          "Image grisee et annotee AI generee"
        ];

        persist();
        renderAiWorkspace();
      })();

      return;
    }

    persist();
    renderAiWorkspace();
  }, 350);
}

function renderAiWorkspace() {
  const container = document.getElementById("view-ai");

  if (!state.patients.length) {
    container.innerHTML = "<article class='card'><p class='empty'>Aucun dossier disponible.</p></article>";
    return;
  }

  const activePatient = getPatientById(state.activeAiPatientId) || state.patients[0];
  state.activeAiPatientId = activePatient.id;

  const selectedExam =
    getExamById(activePatient, state.selectedExamId) ||
    (activePatient.exams.length ? activePatient.exams[0] : null);

  if (selectedExam) {
    state.selectedExamId = selectedExam.id;
  }

  container.innerHTML = `
    <section class="grid" style="gap: 1rem">
      <article class="card">
        <div class="section-title">
          <h2>Traitements IA</h2>
          <div class="row-actions">
            <button id="back-dashboard-ai" class="ghost-button" type="button">Retour dashboard</button>
            <button id="open-dossier-ai" class="secondary-button" type="button">Ouvrir dossier</button>
          </div>
        </div>
        <label>
          Choisir un dossier patient
          <select id="ai-patient-select" class="select">
            ${state.patients
              .map(
                (p) =>
                  `<option value='${esc(p.id)}' ${p.id === activePatient.id ? "selected" : ""}>${esc(
                    p.dossierRef
                  )} - ${esc(p.fullName)}</option>`
              )
              .join("")}
          </select>
        </label>
      </article>

      <section class="ai-layout">
        <article class="card">
          <h3>IRM du dossier (${activePatient.exams.length})</h3>
          <table class="ai-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>IRM</th>
                <th>Statut IA</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${activePatient.exams.length
                ? activePatient.exams
                    .map(
                      (exam) => `
                  <tr class="${exam.id === state.selectedExamId ? "active" : ""}" data-select-exam="${esc(exam.id)}">
                    <td>${esc(exam.baseline.date)}</td>
                    <td>${esc(exam.baseline.imageLabel)}</td>
                    <td>
                      <span class="status-chip ${statusClass(exam.ai.status)}">${statusLabel(exam.ai.status)}${
                        exam.ai.status === "processing" ? ` (${exam.ai.progress}%)` : ""
                      }</span>
                    </td>
                    <td>
                      <button class="secondary-button run-ai" data-run-ai="${esc(exam.id)}" type="button" ${
                        exam.ai.status === "processing" ? "disabled" : ""
                      }>
                        ${exam.ai.status === "done" ? "Relancer IA" : "Lancer IA"}
                      </button>
                    </td>
                  </tr>
                `
                    )
                    .join("")
                : "<tr><td colspan='4' class='empty'>Aucune IRM dans ce dossier.</td></tr>"}
            </tbody>
          </table>
        </article>

        <article class="card">
          <h3>Comparaison IRM</h3>
          ${selectedExam
            ? `
            <p class="overline">${esc(selectedExam.baseline.imageLabel)} - ${esc(selectedExam.baseline.date)}</p>
            <div class="compare-images">
              <section class="compare-card">
                <p class="overline">IRM de base</p>
                <img src="${esc(selectedExam.baseline.imageUrl)}" alt="IRM base" data-fallback-label="IRM Base" />
                <button class="text-link zoom-image" data-url="${esc(selectedExam.baseline.imageUrl)}" data-label="IRM Base" type="button">Agrandir</button>
                <p>${esc(selectedExam.baseline.comment)}</p>
                <p>Volume: ${esc(selectedExam.baseline.lesionVolumeMm3)} mm3</p>
              </section>
              <section class="compare-card">
                <p class="overline">IRM traitee par IA</p>
                <img src="${esc(
                  selectedExam.ai.imageUrl || buildPlaceholderImage("IRM IA en attente", "ok")
                )}" alt="IRM IA" data-fallback-label="IRM IA" />
                <button class="text-link zoom-image" data-url="${esc(
                  selectedExam.ai.imageUrl || buildPlaceholderImage("IRM IA en attente", "ok")
                )}" data-label="IRM IA" type="button">Agrandir</button>
                <p>Statut: <span class="status-chip ${statusClass(selectedExam.ai.status)}">${statusLabel(
                selectedExam.ai.status
              )}</span></p>
                <p>Volume IA: ${
                  selectedExam.ai.lesionVolumeMm3 ? `${esc(selectedExam.ai.lesionVolumeMm3)} mm3` : "Non disponible"
                }</p>
                <p>Score IA: ${selectedExam.ai.score ? esc(selectedExam.ai.score) : "Non disponible"}</p>
              </section>
            </div>
            <article class="ai-report" style="margin-top: 0.8rem;">
              <p class="overline">Informations IA</p>
              <p>${esc(selectedExam.ai.summary || "Traitement non effectue")}</p>
              <ul class="insight-list">
                ${(selectedExam.ai.insights?.length
                  ? selectedExam.ai.insights
                  : ["Aucun resultat IA pour le moment"]
                )
                  .map((item) => `<li>${esc(item)}</li>`)
                  .join("")}
              </ul>
            </article>
          `
            : "<p class='empty'>Selectionne une IRM a gauche pour afficher la comparaison.</p>"}
        </article>
      </section>
    </section>
  `;

  container.querySelector("#back-dashboard-ai").addEventListener("click", () => {
    renderDashboard();
    showView("view-dashboard");
  });

  container.querySelector("#open-dossier-ai").addEventListener("click", () => {
    state.activePatientId = activePatient.id;
    renderPatientDetail();
    showView("view-patient");
  });

  container.querySelector("#ai-patient-select").addEventListener("change", (event) => {
    state.activeAiPatientId = event.target.value;
    state.selectedExamId = null;
    renderAiWorkspace();
  });

  container.querySelectorAll("[data-select-exam]").forEach((row) => {
    row.addEventListener("click", (event) => {
      if (event.target.closest("button")) {
        return;
      }
      state.selectedExamId = row.dataset.selectExam;
      renderAiWorkspace();
    });
  });

  container.querySelectorAll(".run-ai").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedExamId = btn.dataset.runAi;
      runAiProcessing(activePatient.id, btn.dataset.runAi);
    });
  });

  container.querySelectorAll(".zoom-image").forEach((btn) => {
    btn.addEventListener("click", () => {
      openImageModal(btn.dataset.url, btn.dataset.label);
    });
  });

  attachImageFallbackHandlers(container);
}

async function bootstrap() {
  const versionTag = document.getElementById("app-version");
  if (versionTag) {
    versionTag.textContent = `version ${APP_VERSION}`;
  }

  try {
    const apiPatients = await getPatientsFromApi();
    state.storageMode = "api";
    state.patients = normalizePatients(apiPatients);
  } catch {
    state.storageMode = "local";
    state.patients = normalizePatients(getPatients());
  }

  if (!state.patients.length) {
    state.patients = demoPatients;
  }

  persist();

  if (versionTag) {
    versionTag.textContent = `version ${APP_VERSION} (${state.storageMode === "api" ? "stockage dossier" : "stockage navigateur"})`;
  }

  document.getElementById("nav-dashboard").addEventListener("click", () => {
    renderDashboard();
    showView("view-dashboard");
  });

  document.getElementById("nav-new").addEventListener("click", () => {
    renderNewPatientForm();
    showView("view-new");
  });

  document.getElementById("nav-ai").addEventListener("click", () => {
    state.activeAiPatientId = state.patients.length ? state.patients[0].id : null;
    state.selectedExamId = null;
    renderAiWorkspace();
    showView("view-ai");
  });

  createImageModal();
  renderDashboard();
  showView("view-dashboard");
}

bootstrap();
