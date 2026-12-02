"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CURRENT_USER_KEY,
  defaultState,
  loadCurrentUser,
  saveCurrentUser,
  buildConvexClient,
  parameterDefinitions,
  buildCardPreviewHtml,
  getVisitorCountInfo,
  PORTAL_LAST_UPDATED,
  loadManualsData,
  DEFAULT_MANUALS_DATA
} from "./utils/shr-helpers";

export default function HomePage() {
  const router = useRouter();
  const [loginForm, setLoginForm] = useState({ username: "", password: "", role: "district" });
  const [messages, setMessages] = useState({ login: "", loginType: "", download: "", downloadType: "" });
  const [activeTab, setActiveTab] = useState("dashboard");
  const [backendStatus, setBackendStatus] = useState("checking");
  const [convexReady, setConvexReady] = useState(false);
  const [convexClient, setConvexClient] = useState(null);
  const [apiClient, setApiClient] = useState(null);
  const [districtAnalysis, setDistrictAnalysis] = useState(null);
  const [districtAccounts, setDistrictAccounts] = useState([]);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [downloadReportId, setDownloadReportId] = useState("");
  const [analysisDistrictFilter, setAnalysisDistrictFilter] = useState("All");
  const [conditionDistrictFilter, setConditionDistrictFilter] = useState("All");
  const [visitorInfo, setVisitorInfo] = useState({ count: 17, lastUpdated: PORTAL_LAST_UPDATED });
  const [manualsData, setManualsData] = useState(DEFAULT_MANUALS_DATA);

  useEffect(() => {
    setVisitorInfo(getVisitorCountInfo());
    if (typeof window !== "undefined") {
      setManualsData(loadManualsData());
    }
  }, []);

  useEffect(() => {
    // Check if user is already logged in
    const currentUser = loadCurrentUser();
    if (currentUser) {
      router.push(currentUser.role === "admin" ? "/admin-dashboard" : "/district-dashboard");
    }
  }, [router]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.convex) {
      setConvexReady(true);
    }
  }, []);

  useEffect(() => {
    if (!convexReady) return;
    const client = buildConvexClient();
    if (!client) {
      setBackendStatus("offline");
      return;
    }
    setConvexClient(client);
    setApiClient(window.convex.anyApi);
  }, [convexReady]);

  const getStatusCounts = () => ({ green: 0, yellow: 0, orange: 0, red: 0, grey: 0 });

  const getPieGradient = (status = { green: 0, yellow: 0, orange: 0, red: 0, grey: 0 }) => {
    const total = status.green + status.yellow + status.orange + status.red + status.grey;
    if (!total) {
      return "var(--surface-soft)";
    }

    const greenPct = Math.round((status.green / total) * 100);
    const yellowPct = Math.round((status.yellow / total) * 100);
    const orangePct = Math.round((status.orange / total) * 100);
    const redPct = Math.round((status.red / total) * 100);
    const greyPct = 100 - greenPct - yellowPct - orangePct - redPct;
    const slices = [];

    if (greenPct) slices.push(`var(--green) 0% ${greenPct}%`);
    if (yellowPct) slices.push(`var(--yellow) ${greenPct}% ${greenPct + yellowPct}%`);
    if (orangePct) slices.push(`var(--orange) ${greenPct + yellowPct}% ${greenPct + yellowPct + orangePct}%`);
    if (redPct) slices.push(`var(--red) ${greenPct + yellowPct + orangePct}% ${greenPct + yellowPct + orangePct + redPct}%`);
    if (greyPct) slices.push(`var(--grey) ${greenPct + yellowPct + orangePct + redPct}% 100%`);

    return `conic-gradient(${slices.join(", ")})`;
  };

  const computeDistrictAnalysis = (cards = [], accounts = []) => {
    const analysis = {
      totalCards: 0,
      districts: {},
      overall: {}
    };

    const ensureDistrictEntry = (districtName) => {
      const normalizedDistrict = typeof districtName === "string" ? districtName.trim() : "";
      if (!normalizedDistrict) return null;
      if (!analysis.districts[normalizedDistrict]) {
        analysis.districts[normalizedDistrict] = {
          totalCards: 0
        };
        parameterDefinitions.forEach(({ key }) => {
          analysis.districts[normalizedDistrict][key] = getStatusCounts();
        });
      }
      return analysis.districts[normalizedDistrict];
    };

    parameterDefinitions.forEach(({ key }) => {
      analysis.overall[key] = getStatusCounts();
    });

    const activeDistrictMap = new Map();
    accounts.forEach((account) => {
      if (account?.role === "district" && account?.district) {
        const trimmed = account.district.trim();
        if (trimmed) {
          activeDistrictMap.set(trimmed.toLowerCase(), trimmed);
          ensureDistrictEntry(trimmed);
        }
      }
    });

    cards.forEach((card) => {
      const rawDistrict = typeof card?.district === "string" ? card.district.trim() : "";
      if (!rawDistrict) return;

      if (accounts.length > 0 && !activeDistrictMap.has(rawDistrict.toLowerCase())) {
        return;
      }

      const canonicalDistrict = activeDistrictMap.get(rawDistrict.toLowerCase()) || rawDistrict;
      const districtData = ensureDistrictEntry(canonicalDistrict);
      if (!districtData) return;

      districtData.totalCards += 1;
      analysis.totalCards += 1;

      parameterDefinitions.forEach(({ key }) => {
        const status = card?.evaluations?.[key]?.status || "grey";
        const normalizedStatus = ["green", "yellow", "orange", "red", "grey"].includes(status) ? status : "grey";
        districtData[key][normalizedStatus] += 1;
        analysis.overall[key][normalizedStatus] += 1;
      });
    });

    return analysis;
  };

  const fetchAndApplyDistrictData = async ({ showLoading = false, isActive = () => true } = {}) => {
    if (!convexClient || !apiClient) return;
    if (showLoading) setAnalysisLoading(true);
    try {
      const [cardList, accountList] = await Promise.all([
        convexClient.query(apiClient.cards.list, {}),
        convexClient.query(apiClient.accounts.list, {})
      ]);
      if (!isActive()) return;
      const safeCards = cardList || [];
      const safeAccounts = accountList || [];
      setDistrictAnalysis(computeDistrictAnalysis(safeCards, safeAccounts));
      setDistrictAccounts(safeAccounts.filter(a => a.role === "district"));
    } catch (error) {
      console.warn("Failed to load data:", error);
    } finally {
      if (isActive() && showLoading) setAnalysisLoading(false);
    }
  };

  useEffect(() => {
    if (!convexClient || !apiClient) return;

    let active = true;
    const isActive = () => active;
    fetchAndApplyDistrictData({ showLoading: true, isActive });
    const interval = setInterval(() => fetchAndApplyDistrictData({ showLoading: false, isActive }), 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [convexClient, apiClient]);

  useEffect(() => {
    if (!convexClient || !apiClient) return;
    if (activeTab !== "analysis" && activeTab !== "districtCondition") return;

    let active = true;
    fetchAndApplyDistrictData({ showLoading: false, isActive: () => active });
    return () => {
      active = false;
    };
  }, [activeTab, convexClient, apiClient]);

  async function remoteLoadAccounts() {
    if (!convexClient || !apiClient) return null;
    try {
      return await convexClient.query(apiClient.accounts.list, {});
    } catch (error) {
      console.warn("Convex load accounts error:", error);
      return null;
    }
  }

  async function remoteCreateAccount(account) {
    if (!convexClient || !apiClient) throw new Error("Convex unavailable");
    return await convexClient.mutation(apiClient.accounts.create, account);
  }

  const setMessage = (field, text, type = "") => {
    setMessages((prev) => ({
      ...prev,
      [field]: text,
      [`${field}Type`]: type
    }));
  };

  const handleDownloadPdfById = async (event) => {
    event.preventDefault();
    if (!downloadReportId.trim()) {
      setMessage("download", "Please enter a valid Report ID.", "error");
      return;
    }
    if (!convexClient || !apiClient) {
      setMessage("download", "Database connection unavailable.", "error");
      return;
    }

    try {
      const cardList = await convexClient.query(apiClient.cards.list, {});

      if (downloadReportId.trim() === "SHR-BULK-EXPORT-ID") {
        if (!cardList || cardList.length === 0) {
          setMessage("download", "No Soil Health Report data available to export.", "error");
          return;
        }
        const headers = [
          "Report ID", "District", "Test Center Address", "Test Center ID", "Testing Date",
          "Sample No", "Name", "Address", "Soil Texture", "Moisture Content",
          "pH", "EC", "Organic Carbon", "Nitrogen", "Phosphorous", "Potassium", "Sulphur", "Zinc", "Boron", "Iron", "Manganese", "Copper",
          "Recommendation", "Created At"
        ];

        const rows = cardList.map(card => {
          const escapeCsv = (str) => `"${(str || '').toString().replace(/"/g, '""')}"`;
          return [
            card.id, card.district, escapeCsv(card.testCenterAddress), card.testCenterId, card.testingDate,
            card.surveyNo, escapeCsv(card.farmerName), escapeCsv(card.farmerVillage), card.soilTexture, card.moistureContext,
            card.parameters?.ph, card.parameters?.ec, card.parameters?.organicCarbon, card.parameters?.nitrogen, card.parameters?.phosphorous, card.parameters?.potassium, card.parameters?.sulphur, card.parameters?.zinc, card.parameters?.boron, card.parameters?.iron, card.parameters?.manganese, card.parameters?.copper,
            escapeCsv(card.recommendation), card.createdAt
          ].join(",");
        });

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `soil_health_data_bulk_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setMessage("download", "Bulk download initiated.", "success");
        return;
      }
      const card = cardList?.find(c => c.id === downloadReportId.trim());
      if (!card) {
        setMessage("download", `Report ID ${downloadReportId} not found.`, "error");
        return;
      }

      const html = buildCardPreviewHtml(card).replace("</body>", "<script>window.onload = () => window.print();</script></body>");
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      iframe.contentWindow.document.open();
      iframe.contentWindow.document.write(html);
      iframe.contentWindow.document.close();

      iframe.onload = function () {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 10000);
      };
      setMessage("download", "Download initiated.", "success");
    } catch (err) {
      console.error(err);
      setMessage("download", "Failed to retrieve report.", "error");
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    const { username, password, role } = loginForm;

    if (!convexClient || !apiClient) {
      setMessage("login", "Database connection unavailable. Please check your internet connection and try again.", "error");
      return;
    }

    let account = null;
    try {
      account = await convexClient.query(apiClient.accounts.login, { username, password });
      if (!account) {
        // If no account found, try to initialize default accounts if database is empty
        const accountsRemote = await remoteLoadAccounts();
        if (Array.isArray(accountsRemote) && accountsRemote.length === 0) {
          await Promise.all(defaultState.accounts.map((acct) => remoteCreateAccount(acct).catch(() => null)));
          account = await convexClient.query(apiClient.accounts.login, { username, password });
        }
      }
    } catch (error) {
      console.error("Login error:", error);
      setMessage("login", "Login failed. Please check your credentials and try again.", "error");
      return;
    }

    if (!account) {
      setMessage("login", "Invalid username or password.", "error");
      return;
    }

    if (account.role !== role) {
      setMessage("login", "Account type mismatch. Please select the correct account type.", "error");
      return;
    }

    saveCurrentUser(account);
    setMessage("login", `Login successful! Redirecting...`, "success");
    setTimeout(() => {
      router.push(account.role === "admin" ? "/admin-dashboard" : "/district-dashboard");
    }, 500);
  };

  return (
    <>
      <header className="site-header">
        <div className="container topbar">
          <img src="/assets/soil-logo.png" alt="Department of Soil & Water Conservation, Nagaland logo" className="top-logo top-logo-round top-logo-left" />
          <div className="brand-center">
            <p className="mini-label">Department of Soil & Water Conservation, Nagaland</p>
            <h1>Soil Health Report Research & Training Portal</h1>
            <p className="brand-subtitle">Research and training service</p>
          </div>
          <div className="session-box">
            <span className={`status-dot ${backendStatus}`}></span>
            <span>Main Server Status: {backendStatus === "online" ? "Online" : backendStatus === "offline" ? "Offline" : "Online"}</span>
          </div>
          {/* logo removed to avoid implication of official government branding */}
        </div>
      </header>
      <div className="admin-navbar-full">
        <div className="admin-navbar">
          <button className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>Dashboard</button>
          <button className={`nav-tab ${activeTab === 'analysis' ? 'active' : ''}`} onClick={() => setActiveTab('analysis')}>State Level Nutrient Analysis</button>
          <button className={`nav-tab ${activeTab === 'districtCondition' ? 'active' : ''}`} onClick={() => setActiveTab('districtCondition')}>District Soil Health Condition</button>
          <button className={`nav-tab ${activeTab === 'manuals' ? 'active' : ''}`} onClick={() => setActiveTab('manuals')}>Manuals</button>
          <button className={`nav-tab ${activeTab === 'downloads' ? 'active' : ''}`} onClick={() => setActiveTab('downloads')}>Downloads</button>
          <button className={`nav-tab ${activeTab === 'feedback' ? 'active' : ''}`} onClick={() => setActiveTab('feedback')}>Feedback</button>
          <button className={`nav-tab ${activeTab === 'contact' ? 'active' : ''}`} onClick={() => setActiveTab('contact')}>Support and Contact Us</button>
          <button className={`nav-tab ${activeTab === 'login' ? 'active' : ''}`} onClick={() => setActiveTab('login')}>Login</button>
          <button className={`nav-tab ${activeTab === 'about' ? 'active' : ''}`} onClick={() => setActiveTab('about')}>About Us</button>
        </div>
      </div>
      <main className="home-main">

        {activeTab === 'dashboard' && (
          <>
            <section className="hero-section">
              <div className="container" style={{ display: 'grid', gridTemplateColumns: '1fr' }}>
                <div className="hero-copy">
                  <p className="section-tag">Welcome to the Soil Health Report Research and Training Portal</p>
                  <h2></h2>
                  <p>
                    The portal is Autonomous and run by the Department of Soil & Water Conservation, Nagaland. Administrators can create and manage district users, review district soil data, and monitor generated advisory soil health reports. District users can log in, enter soil testing data, and generate automated, training-ready soil health reports. <strong>This platform is developed and operated by the Nagaland Soil Health Team for research and training Services only</strong></p>
                  <div className="hero-features">
                    <span>Autonomous Soil Health Team Nagaland</span>
                    <span>Scheme Supervise under administration</span>
                    <span>District Account & User Management</span>
                    <span>12 Measured Soil Parameters</span>
                    <span>Texture and Soil-Color Classification</span>
                    <span>Enhanced pH & EC Scale Indicators</span>
                    <span>Auto Recommendation Generator</span>
                    <span>State Level Nutrient Analysis</span>
                    <span>District Soil Health Condition Tracking</span>
                    <span>Permanent API Key Integration</span>
                    <span>Bulk CSV Export & Import</span>
                    <span>Print-Ready PDF Generation & Download</span>
                  </div>
                  <div className="hero-contact">
                    <p><strong>Support & Contact:</strong> Soilandwaterconservation123@gmail.com</p>
                    <p><strong>Phone:</strong> xxx-xxx-xxxx</p>
                    <p><strong>This platform is currently in Demo:</strong> Integration or authorization are pending for approval.</p>
                    <p><strong>Note:</strong> This is a research and training service run by the Department of Soil & Water Conservation, Nagaland. For disclaimer check support and contact us section</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Soil Testing Laboratory Showcase */}
            <section className="lab-section">
              <div className="container">
                <div className="lab-header">
                  <p className="section-tag">Facilities</p>
                  <h3>Soil Testing Laboratory</h3>
                </div>
                <div className="lab-grid">
                  <div className="lab-card">
                    <img src="/assets/lab-1.png" alt="Soil Testing Laboratory Equipment Analysis" className="lab-img" />
                  </div>
                  <div className="lab-card">
                    <img src="/assets/lab-2.png" alt="Soil Testing Glassware and Reagents" className="lab-img" />
                  </div>
                  <div className="lab-card">
                    <img src="/assets/lab-3.png" alt="Distillation Apparatus for Soil Testing" className="lab-img" />
                  </div>
                </div>
              </div>
            </section>

            <section className="info-section" style={{ paddingBottom: '3rem' }}>
              <div className="container info-grid">
                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Soil Health Scheme</p>
                    <h3>Research and Field Support</h3>
                  </div>
                  <p>
                    The programme helps collect soil data, test key parameters, and provide practical recommendations for balanced nutrient use, soil conservation, and better productivity. This department-authorized report is for research and training purposes and is advisory only; it is not a substitute for the official government.
                  </p>
                </article>

                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Benefits</p>
                    <h3>Why This Programme Matters</h3>
                  </div>
                  <ul className="check-list compact">
                    <li>Supports accurate fertilizer and nutrient planning.</li>
                    <li>Improves soil health monitoring across districts.</li>
                    <li>Helps generate recommendation-based soil health reports.</li>
                    <li>Provides programme-wide inspection for the scheme administrator.</li>
                  </ul>
                </article>

                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Importance</p>
                    <h3>Why test your Soil ?</h3>
                  </div>
                  <p>
                    Soil testing is the foundation of sustainable agriculture. It helps farmers identify exact nutrient deficiencies, prevents over-use of fertilizers, optimizes crop yield, and maintains long-term soil fertility while protecting the environment.
                  </p>
                </article>
              </div>
            </section>
          </>
        )}

        {activeTab === 'about' && (
          <section className="info-section" style={{ paddingTop: '2rem', paddingBottom: '3rem', minHeight: '50vh' }}>
            <div className="container info-grid">
              <article className="panel-card" id="aboutUs">
                <div className="card-head">
                  <p className="section-tag">Soil Health Report Team Center</p>
                </div>
                <p>
                  This team center supports scientific soil testing, district coordination, and data-driven advisory for farmers through the Department of Soil & Water Conservation, Nagaland research and training programme.
                </p>
              </article>


              <article className="panel-card">
                <div className="card-head">
                  <p className="section-tag">Programme Credits</p>
                  <h3>Research Programme Team</h3>
                </div>
                <div className="credits-list">
                  <p><strong>Developer Team</strong> MagnuraSDigital Team</p>
                  <p><strong>SHR Portal Advisor:</strong> Directorate Soil Health Card Project Team, Nagaland</p>
                </div>
              </article>
            </div>
          </section>
        )}

        {activeTab === 'analysis' && (
          <section className="analysis-section">
            <div className="container analysis-grid">
              <article className="panel-card">
                <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <p className="section-tag">State Level Nutrient Analysis</p>
                    <h3>{analysisDistrictFilter === "All" ? "Nutrient Analysis result from all Districts" : `Nutrient Analysis result for ${analysisDistrictFilter}`}</h3>
                  </div>
                  <div>
                    <select
                      value={analysisDistrictFilter}
                      onChange={(e) => setAnalysisDistrictFilter(e.target.value)}
                      style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', backgroundColor: '#fff', cursor: 'pointer' }}
                    >
                      <option value="All">All Districts</option>
                      {districtAnalysis?.districts && Object.keys(districtAnalysis.districts).sort().map(dist => (
                        <option key={dist} value={dist}>{dist}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="analysis-content">
                  <div className="pie-row">
                    <div className="pie-grid">
                      {parameterDefinitions.map((param) => {
                        const counts = (analysisDistrictFilter === "All" ? districtAnalysis?.overall?.[param.key] : districtAnalysis?.districts?.[analysisDistrictFilter]?.[param.key]) || getStatusCounts();
                        return (
                          <div key={param.key} className="pie-card">
                            <div className="pie-chart" style={{ background: getPieGradient(counts) }} aria-hidden="true" />
                            <div className="pie-label">
                              <p><strong>{param.label}</strong></p>
                              <div className="status-row"><span>G {counts.green}</span><span>Y {counts.yellow}</span></div>
                              <div className="status-row"><span>O {counts.orange}</span><span>R {counts.red}</span></div>
                              {counts.grey > 0 && <p className="status-note">N/A {counts.grey}</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="analysis-meta">
                    <p><strong>{analysisDistrictFilter === "All" ? (districtAnalysis ? Object.keys(districtAnalysis.districts).length : 0) : 1}</strong> district(s) reporting</p>
                    <p><strong>{analysisDistrictFilter === "All" ? (districtAnalysis?.totalCards ?? 0) : (districtAnalysis?.districts?.[analysisDistrictFilter]?.totalCards ?? 0)}</strong> total soil reports analyzed</p>
                    <span>Status Color Meanings</span>
                    <span className="status-green">🟢GREEN: SUFFICIENT</span>
                    <span className="status-yellow">🟡YELLOW: NEARLY DEFICIENT</span>
                    <span className="status-orange">🟠ORANGE: MODERATE</span>
                    <span className="status-red">🔴RED: DEFICIENT</span>
                    <span className="status-gray">🔘GRAY: NOT APPLICABLE</span>
                    <div className="legend-list">
                      <div><span className="legend-dot legend-green"></span>Optimal</div>
                      <div><span className="legend-dot legend-yellow"></span>Moderate</div>
                      <div><span className="legend-dot legend-red"></span>Attention</div>
                    </div>
                    {analysisLoading && <p className="analysis-note">Loading nutrient summary…</p>}
                    {!analysisLoading && !(analysisDistrictFilter === "All" ? (districtAnalysis?.totalCards ?? 0) : (districtAnalysis?.districts?.[analysisDistrictFilter]?.totalCards ?? 0)) && (
                      <p className="analysis-note">
                        {analysisDistrictFilter === "All"
                          ? "No district nutrient data available yet. Once soil reports are added, this chart will update automatically."
                          : `No nutrient data available yet for ${analysisDistrictFilter}. Once soil reports are added, this chart will update automatically.`}
                      </p>
                    )}
                  </div>
                </div>
              </article>
            </div>
          </section>
        )}

        {activeTab === 'districtCondition' && (
          <section className="workspace-section" style={{ minHeight: '50vh' }}>
            <div className="container panel-grid">
              <article className="panel-card wide-card">
                <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <p className="section-tag">District Overview</p>
                    <h3>District Soil Health Condition</h3>
                  </div>
                  <div>
                    <select
                      value={conditionDistrictFilter}
                      onChange={(e) => setConditionDistrictFilter(e.target.value)}
                      style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', backgroundColor: '#fff', cursor: 'pointer' }}
                    >
                      <option value="All">All Districts</option>
                      {Array.from(new Set(districtAccounts.map(account => account.district?.trim()).filter(Boolean))).sort().map(dist => (
                        <option key={dist} value={dist}>{dist}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="district-condition-list">
                  {districtAccounts.length === 0 ? (
                    <p>No district conditions available at the moment.</p>
                  ) : (
                    districtAccounts.filter(account => conditionDistrictFilter === "All" || (account.district || "").trim() === conditionDistrictFilter).map(account => (
                      <div key={account.id} style={{ marginBottom: '1.5rem', padding: '1rem', border: '1px solid #eee', borderRadius: '8px', background: '#fafbf7' }}>
                        <h4 style={{ margin: '0 0 0.5rem 0', color: '#165f32' }}>{account.district} District</h4>
                        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{account.conditionNote || "No condition note available for this district."}</p>
                      </div>
                    ))
                  )}
                </div>
              </article>
            </div>
          </section>
        )}

        {activeTab === 'manuals' && (
          <section className="workspace-section" style={{ minHeight: '50vh', paddingTop: '2rem', paddingBottom: '3rem' }}>
            <div className="container">
              {/* Admin Note Header Alert */}
              <div style={{
                background: '#eef7ed',
                borderLeft: '4px solid #4caf50',
                padding: '1.25rem 1.5rem',
                borderRadius: '8px',
                marginBottom: '2rem',
                boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
              }}>
                <h4 style={{ margin: '0 0 0.4rem 0', color: '#1b5e20', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>*</span><strong>Note:</strong>
                </h4>
                <p style={{ margin: 0, fontSize: '0.92rem', color: '#2e7d32', lineHeight: '1.5' }}>
                  {manualsData.note}
                </p>
              </div>

              {/* Resource Cards Grid */}
              <div className="info-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' }}>
                {/* Training Materials Card */}
                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Education & Field Guide</p>
                    <h3>📚 Training Materials</h3>
                  </div>
                  <p style={{ fontSize: '0.9rem', color: '#444', lineHeight: '1.6' }}>
                    {manualsData.trainingTitle}
                  </p>
                  <ul className="check-list compact" style={{ marginTop: '1rem' }}>
                    {manualsData.trainingItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </article>

                {/* Operation Guidelines Card */}
                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Standard Operating Procedures</p>
                    <h3>⚙️ Operation Guidelines</h3>
                  </div>
                  <p style={{ fontSize: '0.9rem', color: '#444', lineHeight: '1.6' }}>
                    {manualsData.operationTitle}
                  </p>
                  <ul className="check-list compact" style={{ marginTop: '1rem' }}>
                    {manualsData.operationItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </article>

                {/* Scheme Manuals Card */}
                <article className="panel-card">
                  <div className="card-head">
                    <p className="section-tag">Programme Documentation</p>
                    <h3>📋 Scheme Manuals</h3>
                  </div>
                  <p style={{ fontSize: '0.9rem', color: '#444', lineHeight: '1.6' }}>
                    {manualsData.schemeTitle}
                  </p>
                  <ul className="check-list compact" style={{ marginTop: '1rem' }}>
                    {manualsData.schemeItems.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </article>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'downloads' && (
          <section className="workspace-section" style={{ minHeight: '50vh' }}>
            <div className="container panel-grid">
              <article className="panel-card wide-card">
                <div className="card-head">
                  <p className="section-tag">Resources</p>
                  <h3>Downloads</h3>
                </div>
                <p style={{ marginBottom: '1.5rem' }}>Download Soil Health Report pdf or bulk data by entering 'Report ID' or 'Download ID' below, or find downloadable report templates, offline forms, and other assets here.</p>
                <form onSubmit={handleDownloadPdfById} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', maxWidth: '500px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <input
                      type="text"
                      placeholder="Enter Report ID or Download ID"
                      value={downloadReportId}
                      onChange={(e) => setDownloadReportId(e.target.value)}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
                      required
                    />
                    {messages.download && (
                      <p className={`form-message ${messages.downloadType === "success" ? "message-success" : messages.downloadType === "error" ? "message-error" : ""}`} style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
                        {messages.download}
                      </p>
                    )}
                  </div>
                  <button type="submit" className="button button-primary">Download PDF</button>
                </form>
              </article>
            </div>
          </section>
        )}

        {activeTab === 'feedback' && (
          <section className="workspace-section" style={{ minHeight: '50vh' }}>
            <div className="container panel-grid">
              <article className="panel-card wide-card">
                <div className="card-head">
                  <p className="section-tag">Communication</p>
                  <h3>Feedback & Reports</h3>
                </div>
                <p>Review feedback, bug reports, and change needed suggestions submitted by Soil Health Team, Directorate of Soil and Water Conservation, Nagaland</p>
              </article>
            </div>
          </section>
        )}

        {activeTab === 'contact' && (
          <section className="contact-section">
            <div className="container contact-grid">
              <div className="contact-card">
                <div className="card-head">
                  <p className="section-tag">Support & Contact</p>
                  <h3>Reach the Support Team</h3>
                </div>
                <div className="contact-info">
                  <p><strong>Email:</strong> Soilandwaterconservation123@gmail.com</p>
                  <p>
                    <strong>Contact us</strong>
                    <br />DIRECTORATE OF SOIL AND WATER CONSERVATION
                    <br />AG COLONY
                    <br />KOHIMA, NAGALAND,
                    <br />PIN-797001
                    <br />PHONE NO: (0370)2241445
                  </p>
                  <p><strong>Send Us Feedback:</strong>Report any errors, bugs, or needed changes</p>
                  <p><strong>API Integration:</strong> Secure API keys and bulk data export capabilities are now available in the Administrator dashboard for integrating Soil Health Report data with external systems.</p>
                  <p><strong>Autonomous State Initiative:</strong> Please note that this Research & Training Service is an autonomous state scheme developed independently for the state of Nagaland. It is not affiliated with or part of any central scheme.</p>
                  <p><strong>Disclaimer:</strong> <strong>This platform is developed and operated by the Nagaland Soil Health Project Team (Autonomous) for research and training purposes only.</strong> The report generated is advisory and NOT the legally recognised Government of India Soil Health Card. For the official Soil Health Card, please visit soilhealth.dac.gov.in</p>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === 'login' && (
          <section className="hero-section" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
            <div className="container" style={{ maxWidth: '450px', width: '100%' }}>
              <div className="login-card" style={{ margin: '0' }}>
                <div className="card-head">
                  <p className="section-tag">Portal Access</p>
                  <h3>Login to Soil Health Report System</h3>
                </div>
                <form id="loginForm" onSubmit={handleLoginSubmit} className="stack-form">
                  <label>
                    <span>Select Account</span>
                    <select
                      value={loginForm.role}
                      onChange={(event) => setLoginForm((prev) => ({ ...prev, role: event.target.value }))}
                      required
                    >
                      <option value="district">District</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </label>
                  <label>
                    <span>Username</span>
                    <input
                      type="text"
                      value={loginForm.username}
                      onChange={(event) => setLoginForm((prev) => ({ ...prev, username: event.target.value }))}
                      placeholder="Enter your username"
                      required
                    />
                  </label>
                  <label>
                    <span>Password</span>
                    <input
                      type="password"
                      value={loginForm.password}
                      onChange={(event) => setLoginForm((prev) => ({ ...prev, password: event.target.value }))}
                      placeholder="Enter your password"
                      required
                    />
                  </label>
                  <button type="submit" className="button button-primary">Login</button>
                </form>
                <div className="login-help">
                  <p><strong>Forgot Login Details? Contact Administrator</strong></p>
                  <p className="help-note">Contact the programme administrator for your credentials.</p>
                </div>
                <p className={`form-message ${messages.loginType === "success" ? "message-success" : messages.loginType === "error" ? "message-error" : ""}`} aria-live="polite">{messages.login}</p>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-col-brand">
            <div className="footer-logo-group">
              <img src="/assets/gon-logo.png" alt="Government of Nagaland" className="footer-logo footer-logo-round" />
              <img src="/assets/soil-logo.png" alt="Department of Soil & Water Conservation" className="footer-logo footer-logo-round" />
            </div>
            <p className="footer-brand-text">
              Department of Soil & Water Conservation,<br />
              Government of Nagaland.
            </p>
          </div>

          <div className="footer-col">
            <h4>GOVERNMENT PORTALS</h4>
            <ul className="footer-links">
              <li><a href="https://necouncil.gov.in" target="_blank" rel="noopener noreferrer">necouncil.gov.in</a></li>
              <li><a href="https://nagaland.gov.in" target="_blank" rel="noopener noreferrer">Nagaland State Portal</a></li>
              <li><a href="https://india.gov.in" target="_blank" rel="noopener noreferrer">National Portal of India</a></li>
              <li><a href="https://snwc.nagaland.gov.in/" target="_blank" rel="noopener noreferrer">snwc.nagaland.gov.in</a></li>
            </ul>
          </div>

          <div className="footer-col">
            <h4>VISITOR COUNT</h4>
            <div style={{ fontSize: '0.85rem', color: '#b8b8b8', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <p style={{ margin: 0 }}>Total Visitors: <span style={{ color: '#ff6b6b', fontWeight: '700' }}>{visitorInfo.count.toLocaleString()}</span></p>
              <p style={{ margin: 0 }}>Last Portal Updated: <span style={{ color: '#ff6b6b', fontWeight: '700' }}>{visitorInfo.lastUpdated}</span></p>
            </div>
          </div>
        </div>

        <div className="footer-bottom-bar">
          <div className="footer-bottom-text">
            © All Rights Reserved 2026 - Department of Soil & Water Conservation, Nagaland | Research & Training Service | Designed & developed by MagnuraSDigital Team
          </div>
        </div>
      </footer>
    </>
  );
}
