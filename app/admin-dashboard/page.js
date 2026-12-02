"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  CURRENT_USER_KEY,
  parameterDefinitions,
  defaultState,
  loadCurrentUser,
  saveCurrentUser,
  evaluateParameter,
  getRecommendationLines,
  buildCardPreviewHtml,
  formatDate,
  getStatusClass,
  buildConvexClient,
  getVisitorCountInfo,
  PORTAL_LAST_UPDATED,
  loadManualsData,
  saveManualsData,
  DEFAULT_MANUALS_DATA
} from "../utils/shr-helpers";

export default function AdminDashboard() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);
  const [state, setState] = useState(defaultState);
  const [selectedCard, setSelectedCard] = useState(null);
  const [previewHtml, setPreviewHtml] = useState("");
  const [convexReady, setConvexReady] = useState(false);
  const [convexClient, setConvexClient] = useState(null);
  const [apiClient, setApiClient] = useState(null);
  const [districtAccountForm, setDistrictAccountForm] = useState({ district: "", officerName: "", username: "", password: "", address: "" });
  const [messages, setMessages] = useState({ districtAccount: "", districtAccountType: "", bulkUpload: "", bulkUploadType: "" });
  const [activeTab, setActiveTab] = useState("dashboard");
  const [apiKeys, setApiKeys] = useState([]);
  const [copyMessage, setCopyMessage] = useState("");
  const [districtFilter, setDistrictFilter] = useState("All");
  const [editingAccountId, setEditingAccountId] = useState(null);
  const [editAccountForm, setEditAccountForm] = useState({ district: "", officerName: "", username: "", password: "", address: "" });
  const [visitorInfo, setVisitorInfo] = useState({ count: 17, lastUpdated: PORTAL_LAST_UPDATED });

  useEffect(() => {
    setVisitorInfo(getVisitorCountInfo());
  }, []);

  const API_KEYS_STORAGE_KEY = "shr-permanent-api-keys";
  const [manualsForm, setManualsForm] = useState({
    note: DEFAULT_MANUALS_DATA.note,
    trainingTitle: DEFAULT_MANUALS_DATA.trainingTitle,
    trainingItemsText: DEFAULT_MANUALS_DATA.trainingItems.join("\n"),
    operationTitle: DEFAULT_MANUALS_DATA.operationTitle,
    operationItemsText: DEFAULT_MANUALS_DATA.operationItems.join("\n"),
    schemeTitle: DEFAULT_MANUALS_DATA.schemeTitle,
    schemeItemsText: DEFAULT_MANUALS_DATA.schemeItems.join("\n")
  });

  const [manualsMessage, setManualsMessage] = useState({ text: "", type: "" });

  useEffect(() => {
    if (typeof window !== "undefined") {
      const data = loadManualsData();
      setManualsForm({
        note: data.note,
        trainingTitle: data.trainingTitle,
        trainingItemsText: data.trainingItems.join("\n"),
        operationTitle: data.operationTitle,
        operationItemsText: data.operationItems.join("\n"),
        schemeTitle: data.schemeTitle,
        schemeItemsText: data.schemeItems.join("\n")
      });
    }
  }, []);

  const handleSaveManualsData = (e) => {
    e.preventDefault();
    const updatedData = {
      note: manualsForm.note.trim(),
      trainingTitle: manualsForm.trainingTitle.trim(),
      trainingItems: manualsForm.trainingItemsText.split("\n").map(s => s.trim()).filter(Boolean),
      operationTitle: manualsForm.operationTitle.trim(),
      operationItems: manualsForm.operationItemsText.split("\n").map(s => s.trim()).filter(Boolean),
      schemeTitle: manualsForm.schemeTitle.trim(),
      schemeItems: manualsForm.schemeItemsText.split("\n").map(s => s.trim()).filter(Boolean)
    };
    saveManualsData(updatedData);
    setManualsMessage({ text: "All Manuals & Guidelines content updated successfully! Live changes are now active on the home page.", type: "success" });
    setTimeout(() => setManualsMessage({ text: "", type: "" }), 4000);
  };

  const handleResetManualsData = () => {
    if (!confirm("Are you sure you want to reset all Manuals content to default?")) return;
    saveManualsData(DEFAULT_MANUALS_DATA);
    setManualsForm({
      note: DEFAULT_MANUALS_DATA.note,
      trainingTitle: DEFAULT_MANUALS_DATA.trainingTitle,
      trainingItemsText: DEFAULT_MANUALS_DATA.trainingItems.join("\n"),
      operationTitle: DEFAULT_MANUALS_DATA.operationTitle,
      operationItemsText: DEFAULT_MANUALS_DATA.operationItems.join("\n"),
      schemeTitle: DEFAULT_MANUALS_DATA.schemeTitle,
      schemeItemsText: DEFAULT_MANUALS_DATA.schemeItems.join("\n")
    });
    setManualsMessage({ text: "All Manuals & Guidelines content reset to defaults.", type: "success" });
    setTimeout(() => setManualsMessage({ text: "", type: "" }), 4000);
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedKeys = localStorage.getItem(API_KEYS_STORAGE_KEY);
      if (savedKeys) {
        try {
          setApiKeys(JSON.parse(savedKeys));
        } catch (e) {
          console.error("Failed to parse saved API keys:", e);
        }
      }
    }
  }, []);

  const saveApiKeysToStorage = (keys) => {
    setApiKeys(keys);
    if (typeof window !== "undefined") {
      localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(keys));
    }
  };

  const handleGenerateApiKey = () => {
    const newKeyObj = {
      id: "key-" + Date.now(),
      key: "shr_api_" + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15),
      createdAt: new Date().toISOString()
    };
    const updatedKeys = [newKeyObj, ...apiKeys];
    saveApiKeysToStorage(updatedKeys);
  };

  const handleDeleteApiKey = (keyId) => {
    if (!confirm("Are you sure you want to delete this API key?")) return;
    const updatedKeys = apiKeys.filter((item) => item.id !== keyId);
    saveApiKeysToStorage(updatedKeys);
  };

  const handleCopyKey = (keyString) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(keyString);
      setCopyMessage("API key copied to clipboard!");
      setTimeout(() => setCopyMessage(""), 3000);
    }
  };

  useEffect(() => {
    const user = loadCurrentUser();
    if (!user || user.role !== "admin") {
      router.push("/");
      return;
    }
    setCurrentUser(user);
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
      console.error("[Admin] Failed to build Convex client");
      return;
    }
    console.log("[Admin] Convex client initialized");
    setConvexClient(client);
    setApiClient(window.convex.anyApi);
  }, [convexReady]);

  useEffect(() => {
    if (!convexClient || !apiClient) return;

    const loadData = async () => {
      const [accounts, cards] = await Promise.all([remoteLoadAccounts(), remoteLoadCards()]);
      if (accounts) {
        setState((prev) => ({ ...prev, accounts }));
      }
      if (cards) {
        setState((prev) => ({ ...prev, cards }));
      }
    };
    loadData();

    const interval = setInterval(loadData, 15000);
    return () => clearInterval(interval);
  }, [convexClient, apiClient]);

  async function remoteLoadAccounts() {
    if (!convexClient || !apiClient) return null;
    try {
      return await convexClient.query(apiClient.accounts.list, {});
    } catch (error) {
      console.warn("Convex load accounts error:", error);
      return null;
    }
  }

  async function remoteLoadCards(district = null) {
    if (!convexClient || !apiClient) return null;
    try {
      return await convexClient.query(apiClient.cards.list, { district });
    } catch (error) {
      console.warn("Convex load cards error:", error);
      return null;
    }
  }

  async function remoteCreateAccount(account) {
    if (!convexClient || !apiClient) throw new Error("Convex backend unavailable. Please check your connection.");
    try {
      console.log("[Admin] Creating account:", account);
      const result = await convexClient.mutation(apiClient.accounts.create, account);
      console.log("[Admin] Account created:", result);
      // Reload accounts from Convex to ensure consistency
      const updatedAccounts = await remoteLoadAccounts();
      if (updatedAccounts) {
        setState((prev) => ({ ...prev, accounts: updatedAccounts }));
      }
      return result;
    } catch (error) {
      console.error("[Admin] Failed to create account:", error.message || error);
      throw new Error(error.message || "Failed to create account. Please try again.");
    }
  }

  async function remoteUpdateAccount(account) {
    if (!convexClient || !apiClient) throw new Error("Convex backend unavailable. Please check your connection.");
    try {
      const result = await convexClient.mutation(apiClient.accounts.update, account);
      // Reload accounts from Convex to ensure consistency
      const updatedAccounts = await remoteLoadAccounts();
      if (updatedAccounts) {
        setState((prev) => ({ ...prev, accounts: updatedAccounts }));
      }
      return result;
    } catch (error) {
      console.error("Failed to update account in Convex:", error);
      throw new Error("Failed to update account. Please try again.");
    }
  }

  async function remoteDeleteAccount(accountId) {
    if (!convexClient || !apiClient) throw new Error("Convex backend unavailable. Please check your connection.");
    try {
      const result = await convexClient.mutation(apiClient.accounts.deleteAccount, { id: accountId });
      // Reload accounts from Convex to ensure consistency
      const updatedAccounts = await remoteLoadAccounts();
      if (updatedAccounts) {
        setState((prev) => ({ ...prev, accounts: updatedAccounts }));
      }
      return result;
    } catch (error) {
      console.error("Failed to delete account from Convex:", error);
      throw new Error("Failed to delete account. Please try again.");
    }
  }

  async function remoteSaveCard(card) {
    if (!convexClient || !apiClient) throw new Error("Convex backend unavailable. Please check your connection.");
    try {
      const result = await convexClient.mutation(apiClient.cards.save, card);
      // Reload cards from Convex to ensure consistency
      const updatedCards = await remoteLoadCards();
      if (updatedCards) {
        setState((prev) => ({ ...prev, cards: updatedCards }));
      }
      return result;
    } catch (error) {
      console.error("Failed to save card to Convex:", error);
      throw new Error("Failed to save card. Please try again.");
    }
  }

  async function remoteDeleteCard(cardId) {
    if (!convexClient || !apiClient) throw new Error("Convex backend unavailable. Please check your connection.");
    try {
      const result = await convexClient.mutation(apiClient.cards.deleteCard, { id: cardId });
      // Reload cards from Convex to ensure consistency
      const updatedCards = await remoteLoadCards();
      if (updatedCards) {
        setState((prev) => ({ ...prev, cards: updatedCards }));
      }
      return result;
    } catch (error) {
      console.error("Failed to delete card from Convex:", error);
      throw new Error("Failed to delete card. Please try again.");
    }
  }

  const accounts = useMemo(() => state.accounts, [state.accounts]);
  const districtAccounts = useMemo(() => accounts.filter((account) => account.role === "district"), [accounts]);

  const adminStats = [
    { value: districtAccounts.length, label: "District Accounts", note: "Managed by scheme administrator" },
    { value: state.cards.length, label: "Reports Generated", note: "All district data visible here" },
    { value: new Set(state.cards.map((card) => card.district)).size, label: "Active Districts", note: "Districts with at least one report" }
  ];

  const setMessage = (field, text, type = "") => {
    setMessages((prev) => ({
      ...prev,
      [field]: text,
      [`${field}Type`]: type
    }));
  };

  const handleLogout = () => {
    saveCurrentUser(null);
    router.push("/");
  };

  const handleCreateDistrictAccount = async (event) => {
    event.preventDefault();
    const district = districtAccountForm.district.trim();
    const officerName = districtAccountForm.officerName.trim();
    const username = districtAccountForm.username.trim();
    const password = districtAccountForm.password;
    const address = districtAccountForm.address.trim();
    if (accounts.some((account) => account.username.toLowerCase() === username.toLowerCase())) {
      setMessage("districtAccount", "Username already exists. Choose another username.", "error");
      return;
    }
    const newAccount = {
      id: `district-${Date.now()}`,
      role: "district",
      district,
      officerName,
      username,
      password,
      address,
      createdAt: new Date().toISOString()
    };

    if (!convexClient || !apiClient) {
      setMessage("districtAccount", "Database connection unavailable. Please check your internet connection and try again.", "error");
      return;
    }

    try {
      await remoteCreateAccount(newAccount);
      setDistrictAccountForm({ district: "", officerName: "", username: "", password: "", address: "" });
      setMessage("districtAccount", `District account created for ${district}.`, "success");
    } catch (error) {
      console.error("Create account error:", error);
      setMessage("districtAccount", error.message || "Failed to create account. Please try again.", "error");
    }
  };

  const handleViewCard = (cardId) => {
    const card = state.cards.find((entry) => entry.id === cardId);
    if (!card) return;
    setSelectedCard(card);
    setPreviewHtml(buildCardPreviewHtml(card));
  };

  const handleDeleteCard = async (cardId) => {
    const card = state.cards.find((entry) => entry.id === cardId);
    if (!card) return;
    if (!confirm(`Delete Soil Health Report ${card.id}?`)) return;

    if (!convexClient || !apiClient) {
      setMessage("districtAccount", "Database connection unavailable. Please check your internet connection and try again.", "error");
      return;
    }

    try {
      await remoteDeleteCard(cardId);
      setMessage("districtAccount", `Deleted Soil Health Report ${card.id}.`, "success");
    } catch (error) {
      console.error("Delete card error:", error);
      setMessage("districtAccount", error.message || "Failed to delete report. Please try again.", "error");
    }
  };

  const handleDeleteAccount = async (accountId) => {
    const account = state.accounts.find((entry) => entry.id === accountId);
    if (!account) return;
    if (!confirm(`Delete district account "${account.username}" (${account.district})?`)) return;

    if (!convexClient || !apiClient) {
      setMessage("districtAccount", "Database connection unavailable. Please check your internet connection and try again.", "error");
      return;
    }

    try {
      await remoteDeleteAccount(accountId);
      setMessage("districtAccount", `Deleted account for ${account.district}.`, "success");
    } catch (error) {
      console.error("Delete account error:", error);
      setMessage("districtAccount", error.message || "Failed to delete account. Please try again.", "error");
    }
  };

  const handleEditAccountClick = (account) => {
    setEditingAccountId(account.id);
    setEditAccountForm({ district: account.district || "", officerName: account.officerName || "", username: account.username || "", password: account.password || "", address: account.address || "" });
  };

  const handleSaveAccountEdit = async (accountId) => {
    const account = state.accounts.find((entry) => entry.id === accountId);
    if (!account) return;

    if (state.accounts.some((entry) => entry.id !== accountId && entry.username.toLowerCase() === editAccountForm.username.trim().toLowerCase())) {
      setMessage("districtAccount", "Username already exists. Choose another username.", "error");
      return;
    }
    const updatedAccount = {
      ...account,
      district: editAccountForm.district.trim() || account.district,
      officerName: editAccountForm.officerName.trim() || account.officerName,
      username: editAccountForm.username.trim() || account.username,
      password: editAccountForm.password.trim() || account.password,
      address: editAccountForm.address.trim() || account.address
    };
    if (!convexClient || !apiClient) {
      setMessage("districtAccount", "Database connection unavailable. Please check your internet connection and try again.", "error");
      return;
    }
    try {
      await remoteUpdateAccount(updatedAccount);
      setState((prev) => ({ ...prev, accounts: prev.accounts.map((entry) => (entry.id === accountId ? updatedAccount : entry)) }));
      setEditingAccountId(null);
      setMessage("districtAccount", `Updated account for ${updatedAccount.district}.`, "success");
    } catch (error) {
      console.error("Update account error:", error);
      setMessage("districtAccount", error.message || "Failed to update account. Please try again.", "error");
    }
  };

  const handleBulkUpload = async (event) => {
    event.preventDefault();
    const file = event.target.files?.[0] || null;
    if (!file) {
      setMessage("bulkUpload", "Please select a CSV file to upload.", "error");
      return;
    }
    const text = await file.text();
    const lines = text.split("\n").filter((line) => line.trim());
    if (lines.length < 2) {
      setMessage("bulkUpload", "CSV file must contain at least a header row and one data row.", "error");
      return;
    }
    const headers = lines[0].split(",").map((h) => h.trim());
    const expectedHeaders = ["District", "Officer Name", "Username", "Password", "Address"];
    if (!expectedHeaders.every((header) => headers.includes(header))) {
      setMessage("bulkUpload", "CSV headers must be: District, Officer Name, Username, Password, Address", "error");
      return;
    }
    let successCount = 0;
    let errorCount = 0;
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",").map((v) => v.trim());
      if (values.length !== 5) {
        errorCount++;
        continue;
      }
      const [district, officerName, username, password, address] = values;
      if (!district || !officerName || !username || !password || !address) {
        errorCount++;
        continue;
      }
      if (state.accounts.some((acc) => acc.username.toLowerCase() === username.toLowerCase())) {
        errorCount++;
        continue;
      }
      const newAccount = {
        id: `district-${Date.now()}-${i}`,
        role: "district",
        district,
        officerName,
        username,
        password,
        address,
        createdAt: new Date().toISOString()
      };
      if (!convexClient || !apiClient) {
        errorCount++;
        continue;
      }
      try {
        await remoteCreateAccount(newAccount);
        successCount++;
      } catch (error) {
        console.error("Bulk account creation failed:", error);
        errorCount++;
      }
    }
    setMessage("bulkUpload", `Bulk upload completed. ${successCount} accounts created, ${errorCount} errors.`, successCount > 0 ? "success" : "error");
  };

  const downloadCardPdf = (card) => {
    if (!card) {
      alert("No card selected to download.");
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
  };



  if (!currentUser) {
    return <div style={{ textAlign: 'center', padding: '2rem' }}>Loading...</div>;
  }

  return (
    <>
      <header className="site-header">
        <div className="container topbar">
          <img src="/assets/soil-logo.png" alt="Department of Soil & Water Conservation, Nagaland logo" className="top-logo top-logo-round top-logo-left" />
          <div className="brand-center">
            <p className="mini-label">Department of Soil & Water Conservation, Nagaland</p>
            <h1>Soil Health Report Research Programme</h1>
            <p className="brand-subtitle">Research and training portal</p>
          </div>
          <div className="session-box">
            <span className="status-dot"></span>
            <span>Admin: {currentUser.username}</span>
          </div>
        </div>
      </header>
      <div className="admin-navbar-full">
        <div className="admin-navbar">
          <button className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>Admin Dashboard</button>
          <button className={`nav-tab ${activeTab === 'district-accounts' ? 'active' : ''}`} onClick={() => setActiveTab('district-accounts')}>District Accounts</button>
          <button className={`nav-tab ${activeTab === 'all-district-data' ? 'active' : ''}`} onClick={() => setActiveTab('all-district-data')}>All District Data</button>
          <button className={`nav-tab ${activeTab === 'manuals' ? 'active' : ''}`} onClick={() => setActiveTab('manuals')}>Manuals</button>
          <button className={`nav-tab ${activeTab === 'api-integration' ? 'active' : ''}`} onClick={() => setActiveTab('api-integration')}>API Integration</button>
        </div>
      </div>
      <main>
        <section className="workspace-section">
          <div className="container">
            <div className="workspace-header">
              <div>
                <p className="section-tag">Dashboard</p>
                <h2>Scheme Administrator Dashboard</h2>
                <p>Create district users, inspect all district records, and monitor programme activity.</p>
              </div>
              <div className="toolbar-actions">
                <Link href="/" className="button button-secondary">Home</Link>
                <button type="button" className="button button-primary" onClick={handleLogout}>Logout</button>
              </div>
            </div>

            {activeTab === 'dashboard' && (
              <>
                <div className="stats-grid">
                  {adminStats.map((item) => (
                    <article key={item.label} className="stat-card">
                      <strong>{item.value}</strong>
                      <span>{item.label}</span>
                      <p>{item.note}</p>
                    </article>
                  ))}
                </div>

                <div className="panel-grid">
                  <article className="panel-card wide-card">
                    <div className="card-head">
                      <p className="section-tag">Create District User</p>
                      <h3>Scheme Administrator Control</h3>
                    </div>
                    <form onSubmit={handleCreateDistrictAccount} className="form-grid">
                      <label>
                        <span>District</span>
                        <input type="text" value={districtAccountForm.district} onChange={(event) => setDistrictAccountForm((prev) => ({ ...prev, district: event.target.value }))} placeholder="Example: Dimapur" required />
                      </label>
                      <label>
                        <span>Officer Name</span>
                        <input type="text" value={districtAccountForm.officerName} onChange={(event) => setDistrictAccountForm((prev) => ({ ...prev, officerName: event.target.value }))} placeholder="District officer name" required />
                      </label>
                      <label>
                        <span>Username</span>
                        <input type="text" value={districtAccountForm.username} onChange={(event) => setDistrictAccountForm((prev) => ({ ...prev, username: event.target.value }))} placeholder="Create username" required />
                      </label>
                      <label>
                        <span>Password</span>
                        <input type="text" value={districtAccountForm.password} onChange={(event) => setDistrictAccountForm((prev) => ({ ...prev, password: event.target.value }))} placeholder="Create password" required />
                      </label>
                      <label className="span-2">
                        <span>Test Center Address</span>
                        <input type="text" value={districtAccountForm.address} onChange={(event) => setDistrictAccountForm((prev) => ({ ...prev, address: event.target.value }))} placeholder="District test center address" required />
                      </label>
                      <button type="submit" className="button button-primary">Create District Account</button>
                    </form>
                    <p className={`form-message ${messages.districtAccountType === "success" ? "message-success" : messages.districtAccountType === "error" ? "message-error" : ""}`}>{messages.districtAccount}</p>
                  </article>

                  <article className="panel-card">
                    <div className="card-head">
                      <p className="section-tag">Bulk Upload</p>
                      <h3>District Accounts CSV</h3>
                    </div>
                    <div className="bulk-upload-info">
                      <p>Upload multiple district accounts using CSV format.</p>
                      <form className="form-grid">
                        <label className="span-2">
                          <span>CSV File</span>
                          <input type="file" accept=".csv" onChange={handleBulkUpload} />
                        </label>
                      </form>
                    </div>
                    <p className={`form-message ${messages.bulkUploadType === "success" ? "message-success" : messages.bulkUploadType === "error" ? "message-error" : ""}`}>{messages.bulkUpload}</p>
                  </article>
                </div>

              </>
            )}

            {activeTab === 'district-accounts' && (
              <div className="panel-grid">
                <article className="panel-card wide-card">
                  <div className="card-head">
                    <p className="section-tag">District Accounts</p>
                    <h3>Managed Users</h3>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>District</th>
                          <th>Officer</th>
                          <th>Username</th>
                          <th>Password</th>
                          <th>Test Center Address</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {districtAccounts.length ? districtAccounts.map((account) => (
                          <tr key={account.id}>
                            {editingAccountId === account.id ? (
                              <>
                                <td><input type="text" value={editAccountForm.district} onChange={(e) => setEditAccountForm(prev => ({ ...prev, district: e.target.value }))} style={{ width: '100%', padding: '0.25rem' }} /></td>
                                <td><input type="text" value={editAccountForm.officerName} onChange={(e) => setEditAccountForm(prev => ({ ...prev, officerName: e.target.value }))} style={{ width: '100%', padding: '0.25rem' }} /></td>
                                <td><input type="text" value={editAccountForm.username} onChange={(e) => setEditAccountForm(prev => ({ ...prev, username: e.target.value }))} style={{ width: '100%', padding: '0.25rem' }} /></td>
                                <td><input type="text" value={editAccountForm.password} onChange={(e) => setEditAccountForm(prev => ({ ...prev, password: e.target.value }))} style={{ width: '100%', padding: '0.25rem' }} /></td>
                                <td><input type="text" value={editAccountForm.address} onChange={(e) => setEditAccountForm(prev => ({ ...prev, address: e.target.value }))} style={{ width: '100%', padding: '0.25rem' }} /></td>
                                <td>
                                  <button type="button" className="button button-primary" onClick={() => handleSaveAccountEdit(account.id)} style={{ marginRight: '5px' }}>Save</button>
                                  <button type="button" className="button button-secondary" onClick={() => setEditingAccountId(null)}>Cancel</button>
                                </td>
                              </>
                            ) : (
                              <>
                                <td>{account.district}</td>
                                <td>{account.officerName}</td>
                                <td>{account.username}</td>
                                <td>{account.password}</td>
                                <td>{account.address}</td>
                                <td>
                                  <button type="button" className="button button-secondary" onClick={() => handleEditAccountClick(account)} style={{ marginRight: '5px' }}>Edit</button>
                                  <button type="button" className="button button-secondary" onClick={() => handleDeleteAccount(account.id)}>Delete</button>
                                </td>
                              </>
                            )}
                          </tr>
                        )) : (
                          <tr><td colSpan="6">No district accounts created yet.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </article>
              </div>
            )}

            {activeTab === 'all-district-data' && (
              <>
                <div className="panel-grid">
                  <article className="panel-card wide-card">
                    <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                      <div>
                        <p className="section-tag">All District Data</p>
                        <h3>Generated Soil Health Reports</h3>
                      </div>
                      <div>
                        <select
                          value={districtFilter}
                          onChange={(e) => setDistrictFilter(e.target.value)}
                          style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc', backgroundColor: '#fff', cursor: 'pointer' }}
                        >
                          <option value="All">All Districts</option>
                          {Array.from(new Set(state.cards.map(c => c.district))).sort().map(dist => (
                            <option key={dist} value={dist}>{dist}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Report ID</th>
                            <th>District</th>
                            <th>Farmer Name</th>
                            <th>Survey No.</th>
                            <th>Testing Date</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {state.cards.filter(c => districtFilter === "All" || c.district === districtFilter).length ?
                            [...state.cards].filter(c => districtFilter === "All" || c.district === districtFilter).reverse().map((card) => (
                              <tr key={card.id}>
                                <td>{card.id}</td>
                                <td>{card.district}</td>
                                <td>{card.farmerName}</td>
                                <td>{card.surveyNo}</td>
                                <td>{formatDate(card.testingDate)}</td>
                                <td>
                                  <button type="button" className="button button-secondary" onClick={() => handleViewCard(card.id)}>Inspect</button>
                                  <button type="button" className="button button-secondary" onClick={() => handleDeleteCard(card.id)}>Delete</button>
                                </td>
                              </tr>
                            )) : (
                              <tr><td colSpan="6">No Soil Health Reports found.</td></tr>
                            )}
                        </tbody>
                      </table>
                    </div>
                  </article>
                </div>

                {selectedCard && (
                  <article className="panel-card wide-card">
                    <div className="card-head">
                      <p className="section-tag">Report Preview</p>
                      <h3>{selectedCard.id}</h3>
                    </div>
                    <div className="card-actions">
                      <button type="button" className="button button-secondary" onClick={() => downloadCardPdf(selectedCard)}>Download PDF</button>
                    </div>
                    <div className="card-preview full-preview">
                      {previewHtml ? (
                        <iframe
                          title="Soil Health Report Preview"
                          srcDoc={previewHtml}
                          className="preview-frame"
                        />
                      ) : (
                        <div className="empty-state">Select a report to render the Soil Health Report preview.</div>
                      )}
                    </div>
                  </article>
                )}
              </>
            )}

            {activeTab === 'api-integration' && (
              <div className="panel-grid">
                <article className="panel-card wide-card">
                  <div className="card-head">
                    <p className="section-tag">Integration</p>
                    <h3>API Integration Features</h3>
                  </div>
                  <p>Configure permanent API keys, webhooks, and third-party integrations for the Soil Health Report system.</p>

                  <div style={{ marginTop: '2rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
                      <div>
                        <h4>Generate Permanent API Key</h4>
                        <p style={{ fontSize: '0.9rem', color: '#666', margin: 0 }}>Create a secure permanent key for external applications to integrate with Soil Health Report data.</p>
                      </div>
                      <button type="button" className="button button-primary" onClick={handleGenerateApiKey}>Generate New Key</button>
                    </div>

                    {copyMessage && (
                      <p className="form-message message-success" style={{ marginBottom: '1rem' }}>{copyMessage}</p>
                    )}

                    <div className="table-wrap" style={{ marginTop: '1rem', border: '1px solid #e0e0e0', borderRadius: '8px', overflow: 'hidden' }}>
                      <table style={{ margin: 0 }}>
                        <thead>
                          <tr style={{ background: '#f5f7f4' }}>
                            <th>Permanent API Key</th>
                            <th>Created Date</th>
                            <th>Status</th>
                            <th style={{ textAlign: 'right' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {apiKeys.length > 0 ? (
                            apiKeys.map((item) => (
                              <tr key={item.id}>
                                <td>
                                  <code style={{ background: '#eef3eb', padding: '0.35rem 0.6rem', borderRadius: '4px', fontSize: '0.9rem', color: '#165f32', fontWeight: 'bold' }}>
                                    {item.key}
                                  </code>
                                </td>
                                <td>{formatDate(item.createdAt)}</td>
                                <td><span className="param-status status-green">Active (Permanent)</span></td>
                                <td style={{ textAlign: 'right' }}>
                                  <button type="button" className="button button-secondary" onClick={() => handleCopyKey(item.key)} style={{ marginRight: '6px', padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}>
                                    Copy
                                  </button>
                                  <button type="button" className="button button-secondary" onClick={() => handleDeleteApiKey(item.id)} style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem', color: '#b00020' }}>
                                    Delete
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan="4" style={{ textAlign: 'center', padding: '1.5rem', color: '#666' }}>
                                No permanent API keys generated yet. Click "Generate New Key" to create one.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div style={{ marginTop: '3rem', paddingTop: '2rem', borderTop: '1px solid #eee' }}>
                    <h4>Download Soil Health Report Data Across All Districts</h4>
                    <p style={{ marginBottom: '1rem', fontSize: '0.9rem', color: '#666' }}>To download Soil Health Report data across all districts, use the ID below in the Downloads section.</p>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <span style={{ fontWeight: 'bold' }}>Download ID:</span>
                      <input type="text" readOnly value="SHR-BULK-EXPORT-ID" style={{ padding: '0.5rem', border: '1px solid #ccc', borderRadius: '4px', width: '250px' }} />
                    </div>
                  </div>
                </article>
              </div>
            )}

            {activeTab === 'manuals' && (
              <div className="panel-grid">
                <article className="panel-card wide-card">
                  <div className="card-head">
                    <p className="section-tag">Content Management</p>
                    <h3>Edit Home Page Manuals & Guidelines Content</h3>
                  </div>
                  <p style={{ marginBottom: '1.5rem', color: '#555' }}>
                    As the Scheme Administrator, you can edit all text, descriptions, and bullet items displayed under the <strong>Manuals</strong> tab on the Home Page. Any changes saved here will be published immediately for all portal visitors and district users.
                  </p>

                  <form onSubmit={handleSaveManualsData} className="stack-form">
                    {/* 1. Header Note Alert */}
                    <div style={{ padding: '1rem', background: '#eef7ed', borderLeft: '4px solid #4caf50', borderRadius: '6px', marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#1b5e20' }}>1. Manuals Header Note</h4>
                      <label>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Note Text</span>
                        <textarea
                          rows="3"
                          value={manualsForm.note}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, note: e.target.value }))}
                          placeholder="Header note text..."
                          style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                          required
                        />
                      </label>
                    </div>

                    {/* 2. Training Materials */}
                    <div style={{ padding: '1rem', background: '#fafbf7', border: '1px solid #e2e8e0', borderRadius: '8px', marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#165f32' }}>2. 📚 Training Materials Section</h4>
                      <label style={{ marginBottom: '0.8rem', display: 'block' }}>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Section Description</span>
                        <input
                          type="text"
                          value={manualsForm.trainingTitle}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, trainingTitle: e.target.value }))}
                          style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc' }}
                          required
                        />
                      </label>
                      <label>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Bullet Items (One item per line)</span>
                        <textarea
                          rows="4"
                          value={manualsForm.trainingItemsText}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, trainingItemsText: e.target.value }))}
                          placeholder="Enter bullet items, one per line..."
                          style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                          required
                        />
                      </label>
                    </div>

                    {/* 3. Operation Guidelines */}
                    <div style={{ padding: '1rem', background: '#fafbf7', border: '1px solid #e2e8e0', borderRadius: '8px', marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#165f32' }}>3. ⚙️ Operation Guidelines Section</h4>
                      <label style={{ marginBottom: '0.8rem', display: 'block' }}>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Section Description</span>
                        <input
                          type="text"
                          value={manualsForm.operationTitle}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, operationTitle: e.target.value }))}
                          style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc' }}
                          required
                        />
                      </label>
                      <label>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Bullet Items (One item per line)</span>
                        <textarea
                          rows="4"
                          value={manualsForm.operationItemsText}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, operationItemsText: e.target.value }))}
                          placeholder="Enter bullet items, one per line..."
                          style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                          required
                        />
                      </label>
                    </div>

                    {/* 4. Scheme Manuals */}
                    <div style={{ padding: '1rem', background: '#fafbf7', border: '1px solid #e2e8e0', borderRadius: '8px', marginBottom: '1.5rem' }}>
                      <h4 style={{ margin: '0 0 0.5rem 0', color: '#165f32' }}>4. 📋 Scheme Manuals Section</h4>
                      <label style={{ marginBottom: '0.8rem', display: 'block' }}>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Section Description</span>
                        <input
                          type="text"
                          value={manualsForm.schemeTitle}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, schemeTitle: e.target.value }))}
                          style={{ width: '100%', padding: '0.6rem', borderRadius: '4px', border: '1px solid #ccc' }}
                          required
                        />
                      </label>
                      <label>
                        <span style={{ fontWeight: '600', marginBottom: '0.3rem', display: 'block' }}>Bullet Items (One item per line)</span>
                        <textarea
                          rows="4"
                          value={manualsForm.schemeItemsText}
                          onChange={(e) => setManualsForm((prev) => ({ ...prev, schemeItemsText: e.target.value }))}
                          placeholder="Enter bullet items, one per line..."
                          style={{ width: '100%', padding: '0.65rem', borderRadius: '6px', border: '1px solid #ccc', fontFamily: 'inherit' }}
                          required
                        />
                      </label>
                    </div>

                    <div className="form-actions" style={{ marginTop: '1rem', display: 'flex', gap: '10px' }}>
                      <button type="submit" className="button button-primary">Save All Manuals Content</button>
                      <button type="button" className="button button-secondary" onClick={handleResetManualsData}>Reset All to Default</button>
                    </div>
                  </form>

                  {manualsMessage.text && (
                    <p className={`form-message ${manualsMessage.type === "success" ? "message-success" : "message-error"}`} style={{ marginTop: '1rem' }}>
                      {manualsMessage.text}
                    </p>
                  )}
                </article>
              </div>
            )}
          </div>
        </section>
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
