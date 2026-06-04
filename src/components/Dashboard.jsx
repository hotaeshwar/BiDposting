import React, { useState, useEffect, useMemo, useRef } from 'react';
import ExcelJS from 'exceljs';
import { db } from '../firebase';
import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  addDoc,
  deleteDoc,
  getDocs
} from 'firebase/firestore';
import {
  LogOut,
  Plus,
  Trash2,
  Calendar,
  Send,
  PlusCircle,
  X,
  RefreshCw,
  Sliders,
  FolderPlus,
  Search,
  Check,
  Clock,
  Download
} from 'lucide-react';

// --- Static Local Defaults in case Firestore fails/loads slowly ---
const DEFAULT_CLIENTS = [
  "OREN KASAULI",
  "RASIKA ELECTROWORLD",
  "CHUTNEYHOUSE",
  "DEVINEDWELLINGS",
  "DEVINESTUDIO",
  "MJ CREATION ABHOAR",
  "MJ CREATION DELHI-ALAKNANDA",
  "KAMYABI TALKS",
  "MININGAI",
  "ISHAINTERNATIONAL",
  "ISCKONKOROMANGALA",
  "ACTIONCARDETAILING",
  "DND",
  "KCCROSS",
  "RADIENT HOTEL"
];

const DEFAULT_TASK_TYPES = ["POST", "REEL", "STORY"];

export default function Dashboard({ user, handleLogout }) {
  // --- Core States (Initialized with localStorage/defaults) ---
  const [clients, setClients] = useState(() => {
    const local = localStorage.getItem('instagram_tracker_clients');
    if (local) {
      try {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse local clients:", e);
      }
    }
    return DEFAULT_CLIENTS.map(name => ({ id: name, name }));
  });

  const [taskTypes, setTaskTypes] = useState(() => {
    const local = localStorage.getItem('instagram_tracker_task_types');
    if (local) {
      try {
        const parsed = JSON.parse(local);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {
        console.error("Failed to parse local task types:", e);
      }
    }
    return DEFAULT_TASK_TYPES.map(name => ({ id: name, name }));
  });

  const [loadingClients, setLoadingClients] = useState(true);
  const [loadingTypes, setLoadingTypes] = useState(true);

  // Form Fields
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const [datePosted, setDatePosted] = useState(getLocalDateString);
  const [postsCount, setPostsCount] = useState(0);
  const [reelsCount, setReelsCount] = useState(0);
  const [storiesCount, setStoriesCount] = useState(0);
  const [harleenPhone, setHarleenPhone] = useState('919876543210');

  // Dynamic Multi-Task List
  const [taskList, setTaskList] = useState([
    { id: '1', client: '', type: 'POST', platform: 'INSTAGRAM' }
  ]);

  // Client Creation Modal
  const [showClientModal, setShowClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [reportMonth, setReportMonth] = useState(() => new Date().getMonth() + 1);
  const [reportYear, setReportYear] = useState(() => new Date().getFullYear());

  // Toast notifications & clock
  const [toastMessage, setToastMessage] = useState('');
  const [liveDate, setLiveDate] = useState('');
  const [liveTime, setLiveTime] = useState('');
  const toastTimeoutRef = useRef(null);

  // Client search and filtering states
  const [clientSearch, setClientSearch] = useState('');
  const [clientFilterType, setClientFilterType] = useState('ALL'); // 'ALL' | 'ODD' | 'EVEN'

  const triggerToast = (msg) => {
    setToastMessage(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage('');
    }, 4500);
  };

  const getGreeting = () => {
    const hours = new Date().getHours();
    if (hours < 12) return "Good Morning ☀️";
    if (hours < 17) return "Good Afternoon 🌤️";
    return "Good Evening 🌙";
  };

  // Live Time clock loop
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setLiveDate(now.toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric'
      }));
      setLiveTime(now.toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
      }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-populate distribution counts from task list selection
  useEffect(() => {
    let posts = 0;
    let reels = 0;
    let stories = 0;

    taskList.forEach(task => {
      if (!task.client) return; // Only count tasks where a client is selected
      const type = (task.type || '').trim().toUpperCase();
      if (type === 'POST') {
        posts++;
      } else if (type === 'REEL') {
        reels++;
      } else if (type === 'STORY') {
        stories++;
      }
    });

    setPostsCount(posts);
    setReelsCount(reels);
    setStoriesCount(stories);
  }, [taskList]);

  // --- Firestore Sync Listeners ---
  useEffect(() => {
    // Clients Listener
    const clientsQuery = query(collection(db, 'clients'));
    const unsubscribeClients = onSnapshot(clientsQuery, (snapshot) => {
      const list = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const id = docSnap.id;
        list.push({ id: id, name: data.name || id, ...data });
      });
      
      if (list.length > 0) {
        // Sort alphabetically (trimmed & case-insensitive)
        list.sort((a, b) => {
          const nameA = (a.name || '').trim().toUpperCase();
          const nameB = (b.name || '').trim().toUpperCase();
          return nameA.localeCompare(nameB);
        });
        setClients(list);
        localStorage.setItem('instagram_tracker_clients', JSON.stringify(list));
      } else {
        seedDefaultClients();
      }
      setLoadingClients(false);
    }, (error) => {
      console.warn("Firestore loading clients error (using local storage fallback):", error);
      setLoadingClients(false);
    });

    // Task Types Listener
    const typesQuery = query(collection(db, 'taskTypes'));
    const unsubscribeTypes = onSnapshot(typesQuery, (snapshot) => {
      const list = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const id = docSnap.id;
        list.push({ id: id, name: data.name || id, ...data });
      });
      
      // Ensure we have at least the defaults
      const defaultTypes = ["POST", "REEL", "STORY"];
      defaultTypes.forEach(typeName => {
        if (!list.some(t => (t.name || '').toUpperCase() === typeName)) {
          list.push({ id: typeName, name: typeName });
        }
      });

      // Alphabetical sort
      list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      setTaskTypes(list);
      localStorage.setItem('instagram_tracker_task_types', JSON.stringify(list));
      setLoadingTypes(false);
    }, (error) => {
      console.warn("Firestore loading task types error (using local storage fallback):", error);
      setLoadingTypes(false);
    });

    return () => {
      unsubscribeClients();
      unsubscribeTypes();
    };
  }, []);

  // --- Seed Firestore Defaults ---
  const seedDefaultClients = async () => {
    try {
      for (const name of DEFAULT_CLIENTS) {
        const clientRef = doc(db, 'clients', name);
        await setDoc(clientRef, { name: name });
      }
    } catch (e) {
      console.error("Error seeding default clients:", e);
    }
  };

  const seedDefaultTaskTypes = async () => {
    try {
      for (const typeName of DEFAULT_TASK_TYPES) {
        const typeRef = doc(db, 'taskTypes', typeName);
        await setDoc(typeRef, { name: typeName });
      }
    } catch (e) {
      console.error("Error seeding default task types:", e);
    }
  };

  // Alphabetical first-letter odd/even check (A, C, E... Odd; B, D, F... Even)
  const isClientNameOdd = (clientName) => {
    if (!clientName) return true;
    const firstChar = clientName.trim().toUpperCase().charAt(0);
    const code = firstChar.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      const alphaIndex = code - 64; // A=1, B=2, C=3...
      return alphaIndex % 2 !== 0;
    }
    return true; // Default to Odd for other symbols
  };

  // Filter out HARLEEN from clients lists
  const filteredClientsList = useMemo(() => {
    return clients.filter(c => (c.name || '').trim().toUpperCase() !== 'HARLEEN');
  }, [clients]);

  // Group clients dynamically into Odd and Even sets
  const groupedClients = useMemo(() => {
    const odds = [];
    const evens = [];
    filteredClientsList.forEach((client) => {
      if (isClientNameOdd(client.name)) {
        odds.push(client);
      } else {
        evens.push(client);
      }
    });
    return { odds, evens };
  }, [filteredClientsList]);

  // Filter clients for Registry widget based on search query and category tab
  const filteredClients = useMemo(() => {
    return filteredClientsList.filter(c => {
      const matchesSearch = (c.name || '').toLowerCase().includes(clientSearch.toLowerCase());
      const isOdd = isClientNameOdd(c.name);
      const matchesFilter =
        clientFilterType === 'ALL' ||
        (clientFilterType === 'ODD' && isOdd) ||
        (clientFilterType === 'EVEN' && !isOdd);
      return matchesSearch && matchesFilter;
    });
  }, [filteredClientsList, clientSearch, clientFilterType]);

  // --- Dynamic Task builder handlers ---
  const handleAddTaskRow = () => {
    setTaskList(prev => [
      ...prev,
      { id: Date.now().toString(), client: '', type: taskTypes[0]?.name || 'POST', platform: 'INSTAGRAM' }
    ]);
  };

  const handleUpdateTaskRow = (id, field, value) => {
    setTaskList(prev => prev.map(t => {
      if (t.id === id) {
        return { ...t, [field]: value };
      }
      return t;
    }));
  };

  const handleRemoveTaskRow = (id) => {
    if (taskList.length <= 1) {
      triggerToast("You must schedule at least one task!");
      return;
    }
    setTaskList(prev => prev.filter(t => t.id !== id));
  };

  const handleSelectClientFromList = (clientName) => {
    // Find the first task row that doesn't have a client selected
    const emptyRowIndex = taskList.findIndex(t => !t.client);
    if (emptyRowIndex !== -1) {
      // Update that row
      const updatedList = [...taskList];
      updatedList[emptyRowIndex].client = clientName;
      setTaskList(updatedList);
      triggerToast(`Selected @${clientName} for Task Row ${emptyRowIndex + 1}`);
    } else {
      // Add a new row
      setTaskList(prev => [
        ...prev,
        { id: Date.now().toString(), client: clientName, type: taskTypes[0]?.name || 'POST', platform: 'INSTAGRAM' }
      ]);
      triggerToast(`Added task row for @${clientName}`);
    }
  };

  const handleSelectAllOddClients = () => {
    const odds = groupedClients.odds;
    if (odds.length === 0) {
      triggerToast("No Odd clients registered!");
      return;
    }
    const newList = odds.map((c, i) => ({
      id: `${Date.now()}-odd-${i}`,
      client: c.name,
      platform: 'INSTAGRAM',
      type: taskTypes[0]?.name || 'POST'
    }));
    setTaskList(newList);
    triggerToast(`Populated scheduler with all ${odds.length} Odd clients`);
  };

  const handleSelectAllEvenClients = () => {
    const evens = groupedClients.evens;
    if (evens.length === 0) {
      triggerToast("No Even clients registered!");
      return;
    }
    const newList = evens.map((c, i) => ({
      id: `${Date.now()}-even-${i}`,
      client: c.name,
      platform: 'INSTAGRAM',
      type: taskTypes[0]?.name || 'POST'
    }));
    setTaskList(newList);
    triggerToast(`Populated scheduler with all ${evens.length} Even clients`);
  };

  const handleRemoveAllTasks = () => {
    setTaskList([{ id: Date.now().toString(), client: '', type: taskTypes[0]?.name || 'POST', platform: 'INSTAGRAM' }]);
    triggerToast("All task rows cleared");
  };

  const handleClearForm = () => {
    setDatePosted(getLocalDateString());
    setPostsCount(0);
    setReelsCount(0);
    setStoriesCount(0);
    setTaskList([{ id: Date.now().toString(), client: '', type: taskTypes[0]?.name || 'POST', platform: 'INSTAGRAM' }]);
    triggerToast("Form entries reset successfully");
  };

  const handleCreateClient = async (e) => {
    e.preventDefault();
    if (!newClientName.trim()) return;

    const trimmedName = newClientName.trim();
    if (trimmedName.toUpperCase() === 'HARLEEN') {
      triggerToast("Cannot create client 'HARLEEN' as it is a reserved receiver name!");
      return;
    }

    if (clients.some(c => (c.name || '').toUpperCase() === trimmedName.toUpperCase())) {
      triggerToast(`Client "${trimmedName}" already exists!`);
      return;
    }

    try {
      const clientRef = doc(db, 'clients', trimmedName);
      await setDoc(clientRef, { name: trimmedName });
    } catch (err) {
      console.warn('Failed to save client to Firestore, saving locally only:', err);
    }

    // Always update local state & local storage to guarantee immediate local reflection
    setClients(prev => {
      const exists = prev.some(c => (c.name || '').toUpperCase() === trimmedName.toUpperCase());
      if (exists) return prev;
      const updated = [...prev, { id: trimmedName, name: trimmedName }].sort((a, b) => 
        (a.name || '').localeCompare(b.name || '')
      );
      localStorage.setItem('instagram_tracker_clients', JSON.stringify(updated));
      return updated;
    });

    setNewClientName('');
    setShowClientModal(false);
    triggerToast(`Client "${trimmedName}" registered successfully!`);
  };

  const handleDeleteClient = async (clientId, clientName) => {
    if (!window.confirm(`Are you sure you want to remove client @${clientName}?`)) {
      return;
    }
    try {
      const clientRef = doc(db, 'clients', clientId);
      await deleteDoc(clientRef);
    } catch (err) {
      console.warn("Failed to delete client from Firestore, removing locally only:", err);
    }

    // Always update local state & local storage to guarantee immediate local reflection
    setClients(prev => {
      const updated = prev.filter(c => c.id !== clientId);
      localStorage.setItem('instagram_tracker_clients', JSON.stringify(updated));
      return updated;
    });
    triggerToast(`Client @${clientName} removed successfully!`);
  };

  const formatDisplayDate = (dateString) => {
    if (!dateString) return '—';
    const parts = dateString.split('-');
    if (parts.length !== 3) return dateString;
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const fetchMonthlyReportData = async (month, year) => {
    const targetMonthStr = String(month).padStart(2, '0');
    const targetYearStr = String(year);
    
    let allBatches = [];
    try {
      const querySnapshot = await getDocs(collection(db, 'batches'));
      querySnapshot.forEach((docSnap) => {
        allBatches.push(docSnap.data());
      });
    } catch (err) {
      console.warn("Firestore error fetching batches, falling back to local history:", err);
    }
    
    // Fallback/Merge with local storage
    try {
      const local = JSON.parse(localStorage.getItem('instagram_tracker_batches') || '[]');
      if (Array.isArray(local)) {
        local.forEach(l => {
          if (!allBatches.some(b => b.createdAt === l.createdAt)) {
            allBatches.push(l);
          }
        });
      }
    } catch (e) {
      console.error("Failed to parse local batches:", e);
    }
    
    // Filter for target month and year (expected date format YYYY-MM-DD)
    const filtered = allBatches.filter(b => {
      if (!b.date) return false;
      const parts = b.date.split('-');
      return parts[0] === targetYearStr && parts[1] === targetMonthStr;
    });

    // Sort by date ascending
    filtered.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    return filtered;
  };

  const handleDownloadMonthlyReport = async (month, year) => {
    try {
      const data = await fetchMonthlyReportData(month, year);
      const targetMonthStr = String(month).padStart(2, '0');
      
      if (data.length === 0) {
        triggerToast(`No logs found for ${getMonthName(month)} ${year}`);
        return;
      }

      // Initialize ExcelJS Workbook
      const workbook = new ExcelJS.Workbook();
      
      // --- SHEET 1: Daily Summaries ---
      const summarySheet = workbook.addWorksheet('Daily Totals');
      
      // Set title block
      summarySheet.mergeCells('A1:E1');
      const titleCell = summarySheet.getCell('A1');
      titleCell.value = `Monthly Distribution Summary - ${getMonthName(month)} ${year}`;
      titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF1E293B' } };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
      summarySheet.getRow(1).height = 40;
      
      summarySheet.addRow([]); // Blank spacer
      
      // Setup Columns
      summarySheet.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Posts Count', key: 'posts', width: 15 },
        { header: 'Reels Count', key: 'reels', width: 15 },
        { header: 'Stories Count', key: 'stories', width: 15 },
        { header: 'Receiver Phone', key: 'phone', width: 22 }
      ];
      
      // Format Header Row
      const headerRow = summarySheet.getRow(3);
      headerRow.height = 30;
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      
      // Style headers
      ['A3', 'B3', 'C3', 'D3', 'E3'].forEach(cellId => {
        const cell = summarySheet.getCell(cellId);
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF4F46E5' } // Indigo 600
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF312E81' } },
          bottom: { style: 'medium', color: { argb: 'FF312E81' } }
        };
      });

      let totalPosts = 0;
      let totalReels = 0;
      let totalStories = 0;

      // Add Data Rows
      data.forEach((batch, idx) => {
        const rowData = {
          date: formatDisplayDate(batch.date),
          posts: batch.postsCount || 0,
          reels: batch.reelsCount || 0,
          stories: batch.storiesCount || 0,
          phone: batch.harleenPhone || '—'
        };
        
        totalPosts += rowData.posts;
        totalReels += rowData.reels;
        totalStories += rowData.stories;

        const row = summarySheet.addRow(rowData);
        row.height = 22;
        row.alignment = { vertical: 'middle', horizontal: 'center' };
        
        // Zebra striping
        if (idx % 2 === 1) {
          row.eachCell((cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF8FAFC' } // light slate
            };
          });
        }
        
        // Add light borders
        row.eachCell((cell) => {
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
        });
      });

      // Add Totals Row
      const totalRow = summarySheet.addRow({
        date: 'TOTAL',
        posts: totalPosts,
        reels: totalReels,
        stories: totalStories,
        phone: ''
      });
      totalRow.height = 26;
      totalRow.font = { bold: true };
      totalRow.alignment = { vertical: 'middle', horizontal: 'center' };
      totalRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFE0E7FF' } // Indigo 100
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF4F46E5' } },
          bottom: { style: 'double', color: { argb: 'FF4F46E5' } }
        };
      });

      // --- SHEET 2: Detailed Task Log ---
      const detailSheet = workbook.addWorksheet('Task Log Details');
      
      detailSheet.mergeCells('A1:E1');
      const detailTitle = detailSheet.getCell('A1');
      detailTitle.value = `Monthly Task Schedule Details - ${getMonthName(month)} ${year}`;
      detailTitle.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF1E293B' } };
      detailTitle.alignment = { vertical: 'middle', horizontal: 'left' };
      detailSheet.getRow(1).height = 40;
      
      detailSheet.addRow([]); // Blank spacer
      
      detailSheet.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Client Page Handle', key: 'client', width: 28 },
        { header: 'Platform Type', key: 'platform', width: 20 },
        { header: 'Content Type / Task', key: 'task', width: 20 },
        { header: 'Target Receiver', key: 'receiver', width: 18 }
      ];
      
      const detailHeader = detailSheet.getRow(3);
      detailHeader.height = 30;
      detailHeader.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      detailHeader.alignment = { vertical: 'middle', horizontal: 'center' };
      
      ['A3', 'B3', 'C3', 'D3', 'E3'].forEach(cellId => {
        const cell = detailSheet.getCell(cellId);
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF6366F1' } // Indigo 500
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF4338CA' } },
          bottom: { style: 'medium', color: { argb: 'FF4338CA' } }
        };
      });

      let detailRowIdx = 0;
      data.forEach((batch) => {
        const tasks = batch.tasks || [];
        tasks.forEach((task) => {
          const detailRowData = {
            date: formatDisplayDate(batch.date),
            client: `@${(task.client || '').toUpperCase()}`,
            platform: task.platform === 'BOTH' ? 'Instagram & Facebook' : (task.platform || 'INSTAGRAM'),
            task: task.type || 'POST',
            receiver: 'HARLEEN'
          };
          
          const row = detailSheet.addRow(detailRowData);
          row.height = 22;
          row.alignment = { vertical: 'middle', horizontal: 'center' };
          
          // Align client handle to the left
          detailSheet.getCell(`B${row.number}`).alignment = { vertical: 'middle', horizontal: 'left' };
          
          if (detailRowIdx % 2 === 1) {
            row.eachCell((cell) => {
              cell.fill = {
                type: 'pattern',
                pattern: 'solid',
                fgColor: { argb: 'FFF8FAFC' }
              };
            });
          }
          
          row.eachCell((cell) => {
            cell.border = {
              bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };
          });
          
          detailRowIdx++;
        });
      });

      // Write to buffer and trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Distribution_Report_${year}_${targetMonthStr}.xlsx`;
      anchor.click();
      window.URL.revokeObjectURL(url);
      triggerToast(`Report downloaded for ${getMonthName(month)} ${year}`);
    } catch (err) {
      console.error("Excel generation error:", err);
      triggerToast("Failed to generate Excel report.");
    }
  };

  const getMonthName = (m) => {
    const months = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    return months[m - 1] || '';
  };

  // Compile entries, write batch payload to Firestore, and open WhatsApp redirect
  const handleCompileAndSend = async (e) => {
    e.preventDefault();

    const validTasks = taskList.filter(t => t.client !== '');
    if (validTasks.length === 0) {
      triggerToast("Select a Client Page Handle for at least one task!");
      return;
    }

    // 1. Format the compiled list of tasks and daily summaries
    let messageText = `*Social Media Distribution*\n`;
    messageText += `*Date*: ${formatDisplayDate(datePosted)}\n\n`;
    messageText += `*Tasks Scheduled*:\n`;
    validTasks.forEach((task, index) => {
      const isOdd = isClientNameOdd(task.client);
      const label = isOdd ? 'Odd' : 'Even';
      const platformLabel = task.platform === 'BOTH' ? 'Instagram & Facebook' : task.platform;
      messageText += `${index + 1}. @${task.client} [${label}] -> *${task.type}* on *${platformLabel || 'INSTAGRAM'}*\n`;
    });
    messageText += `\n`;
    messageText += `*Daily Distribution Counts*:\n`;
    messageText += `- Posts: *${postsCount}*\n`;
    messageText += `- Reels: *${reelsCount}*\n`;
    messageText += `- Stories: *${storiesCount}*\n`;

    // 2. Log batch data to Firebase Firestore
    const batchPayload = {
      date: datePosted,
      tasks: validTasks.map(t => ({ client: t.client, type: t.type, platform: t.platform || 'INSTAGRAM' })),
      postsCount: Number(postsCount) || 0,
      reelsCount: Number(reelsCount) || 0,
      storiesCount: Number(storiesCount) || 0,
      harleenPhone: harleenPhone,
      createdAt: new Date().toISOString()
    };

    try {
      await addDoc(collection(db, 'batches'), batchPayload);
      triggerToast("Distribution batch logged to Firebase Firestore");
    } catch (err) {
      console.warn("Firestore logging error, saving locally:", err);
      // Save batch history locally
      const localBatches = JSON.parse(localStorage.getItem('instagram_tracker_batches') || '[]');
      localBatches.push(batchPayload);
      localStorage.setItem('instagram_tracker_batches', JSON.stringify(localBatches));
      triggerToast("Distribution batch saved locally");
    }

    const encodedMsg = encodeURIComponent(messageText);
    const url = `https://api.whatsapp.com/send?phone=${harleenPhone}&text=${encodedMsg}`;
    window.open(url, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-50/50 text-slate-800 pb-16 relative">
      {/* Premium Glassmorphic Decorative Circles */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-100/30 blur-3xl pointer-events-none z-0"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-pink-100/30 blur-3xl pointer-events-none z-0"></div>

      <div className="max-w-6xl mx-auto px-4 py-8 relative z-10">
        
        {/* Header */}
        <header className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm mb-8 flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-4 self-stretch sm:self-auto">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/10 shrink-0">
              <Sliders className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Distribution Hub
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-1.5 text-slate-500 font-semibold">
                <div className="text-[11px] font-bold flex items-center gap-1 bg-slate-100/80 border border-slate-200/50 px-2.5 py-1 rounded-xl text-slate-600 shadow-sm">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>{liveDate}</span>
                </div>
                <div className="text-xs font-black bg-indigo-50 border border-indigo-100 text-indigo-700 px-3 py-1 rounded-xl flex items-center gap-1.5 shadow-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-ping"></span>
                  <span>{liveTime}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-4 self-stretch sm:self-auto border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white font-black shadow-sm select-none border-2 border-white ring-4 ring-indigo-50 shrink-0 text-sm">
                {user && user.email ? user.email.substring(0, 2).toUpperCase() : "AD"}
              </div>
              <div className="text-left">
                <p className="text-xs font-black text-indigo-600 leading-none">
                  {getGreeting()}
                </p>
                <p className="text-[10px] font-bold text-slate-500 truncate max-w-[150px] mt-1">{user ? user.email : ''}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="bg-slate-50 hover:bg-red-600 border border-slate-200 hover:border-red-600 text-slate-600 hover:text-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm active:scale-95 hover:scale-105 duration-150 cursor-pointer shrink-0"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Main Dashboard Layout (Grid) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          
          {/* Left Column: Form & Live Checklist (col-span-2) */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Compiler Form */}
            <section className="bg-white border border-slate-100 rounded-3xl p-6 md:p-8 shadow-sm">
              <div className="flex items-center justify-between mb-8 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-3 h-7 rounded-lg bg-gradient-to-b from-indigo-500 to-purple-600 inline-block"></span>
                  <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                    Compile Content Distribution
                  </h2>
                </div>
                <button
                  onClick={() => setShowClientModal(true)}
                  className="text-indigo-600 hover:text-indigo-800 text-xs font-bold flex items-center gap-1.5 py-1.5 px-3 bg-indigo-50 rounded-xl transition-all cursor-pointer active:scale-95 hover:scale-105 duration-150"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Client
                </button>
              </div>

              <form onSubmit={handleCompileAndSend} className="space-y-8">
                
                {/* Top row: Date Selection & Contact */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="scheduleDate" className="text-xs font-bold uppercase tracking-wider text-slate-400">Schedule Date</label>
                    <input
                      id="scheduleDate"
                      type="date"
                      value={datePosted}
                      onChange={(e) => setDatePosted(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-600/10 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 outline-none transition-all"
                      required
                    />
                  </div>
                  
                  {/* Target Receiver Contact with aligned HARLEEN name badge and WhatsApp SVG */}
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Target Receiver Contact</label>
                    <div className="flex items-center gap-2">
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm font-extrabold text-emerald-800 flex items-center gap-1.5 select-none shrink-0 shadow-sm">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        HARLEEN
                      </div>
                      <div className="relative flex-1">
                        <input
                          type="text"
                          placeholder="WhatsApp Number (e.g. 919876543210)"
                          value={harleenPhone}
                          onChange={(e) => setHarleenPhone(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-600/10 rounded-xl pl-10 pr-4 py-3 text-sm font-semibold text-slate-700 outline-none transition-all"
                          required
                        />
                        <svg
                          className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                          fill="currentColor"
                          viewBox="0 0 24 24"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.724-1.455L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.63-1.023-5.101-2.885-6.963C16.578 1.98 14.115.953 11.5 1.008a9.873 9.873 0 00-9.855 9.864c-.002 1.703.454 3.324 1.32 4.757l-.995 3.635 3.738-.98c1.479.807 3.047 1.226 4.649 1.226zm11.365-7.46c-.302-.152-1.791-.883-2.068-.984-.278-.102-.48-.152-.68.151-.2.304-.777.984-.95 1.187-.174.203-.349.228-.652.076-.303-.152-1.277-.47-2.433-1.5-.9-.802-1.507-1.793-1.684-2.097-.177-.304-.019-.469.132-.619.136-.134.303-.354.454-.53.151-.177.202-.304.303-.507.101-.202.05-.38-.025-.531-.076-.152-.68-1.643-.932-2.25-.245-.59-.496-.51-.68-.52-.175-.008-.377-.01-.58-.01-.203 0-.532.076-.81.38-.278.304-1.062 1.039-1.062 2.535 0 1.497 1.088 2.94 1.24 3.143.152.203 2.142 3.272 5.19 4.588.725.313 1.291.5 1.732.64.73.232 1.396.199 1.921.121.585-.087 1.791-.733 2.043-1.442.253-.709.253-1.317.177-1.442-.076-.127-.278-.203-.58-.354z" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Middle Section: Multiple Tasks List Builder */}
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">Tasks Selection Builder</label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllOddClients}
                        className="text-[11px] font-bold py-1.5 px-3 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 rounded-xl flex items-center gap-1 transition-all cursor-pointer active:scale-95 duration-150 shadow-sm"
                      >
                        Add All Odd Clients
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectAllEvenClients}
                        className="text-[11px] font-bold py-1.5 px-3 bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 rounded-xl flex items-center gap-1 transition-all cursor-pointer active:scale-95 duration-150 shadow-sm"
                      >
                        Add All Even Clients
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveAllTasks}
                        className="text-[11px] font-bold py-1.5 px-3 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-xl flex items-center gap-1 transition-all cursor-pointer active:scale-95 duration-150 shadow-sm"
                      >
                        Remove All
                      </button>
                      <button
                        type="button"
                        onClick={handleAddTaskRow}
                        className="text-[11px] font-bold py-1.5 px-3 border border-indigo-200 text-indigo-600 hover:bg-indigo-50 rounded-xl flex items-center gap-1 transition-all cursor-pointer active:scale-95 hover:scale-105 duration-150"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Task Row
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {taskList.map((task, index) => {
                      const isOdd = task.client ? isClientNameOdd(task.client) : null;
                      return (
                        <div
                          key={task.id}
                          className={`flex items-center gap-3 p-3.5 border rounded-2xl transition-all ${
                            isOdd === true
                              ? 'border-purple-200 bg-purple-50/20'
                              : isOdd === false
                                ? 'border-sky-200 bg-sky-50/20'
                                : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          {/* Task Number Indicator */}
                          <div className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-xs font-extrabold flex items-center justify-center text-slate-500 shrink-0">
                            {index + 1}
                          </div>

                          {/* Client Dropdown (Grouped with color separators) */}
                          <div className="flex-1 min-w-0">
                            <select
                              value={task.client}
                              onChange={(e) => handleUpdateTaskRow(task.id, 'client', e.target.value)}
                              className={`w-full border focus:ring-2 rounded-xl px-3 py-2.5 text-xs font-bold outline-none transition-all cursor-pointer ${
                                isOdd === true
                                  ? 'bg-purple-50 border-purple-300 text-purple-700 focus:border-purple-500 focus:ring-purple-200'
                                  : isOdd === false
                                    ? 'bg-sky-50 border-sky-300 text-sky-700 focus:border-sky-500 focus:ring-sky-200'
                                    : 'bg-white border-slate-200 text-slate-700 focus:border-indigo-600 focus:ring-indigo-100'
                              }`}
                              required
                            >
                              <option value="">Choose Client (Odd/Even)...</option>
                              <optgroup label="ODD CLIENTS (Starts: A, C, E, G, I, K, M, O, Q, S, U, W, Y)">
                                {groupedClients.odds.map(c => (
                                  <option
                                    key={c.id}
                                    value={c.name}
                                    style={{ backgroundColor: '#f5f3ff', color: '#6b21a8' }}
                                  >
                                    @{c.name}
                                  </option>
                                ))}
                              </optgroup>
                              <optgroup label="EVEN CLIENTS (Starts: B, D, F, H, J, L, N, P, R, T, V, X, Z)">
                                {groupedClients.evens.map(c => (
                                  <option
                                    key={c.id}
                                    value={c.name}
                                    style={{ backgroundColor: '#f0f9ff', color: '#0369a1' }}
                                  >
                                    @{c.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          </div>

                          {/* Platform Dropdown */}
                          <div className="w-32 shrink-0">
                            <select
                              value={task.platform || 'INSTAGRAM'}
                              onChange={(e) => handleUpdateTaskRow(task.id, 'platform', e.target.value)}
                              className="w-full bg-white border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 rounded-xl px-2.5 py-2.5 text-xs font-bold text-slate-700 outline-none transition-all cursor-pointer"
                              required
                            >
                              <option value="INSTAGRAM">Instagram</option>
                              <option value="FACEBOOK">Facebook</option>
                              <option value="BOTH">Both</option>
                            </select>
                          </div>

                          {/* Task Type Input (Manual Text Entry) */}
                          <div className="w-36 shrink-0">
                            <input
                              type="text"
                              placeholder="Task (e.g. REEL)"
                              value={task.type}
                              onChange={(e) => handleUpdateTaskRow(task.id, 'type', e.target.value)}
                              className="w-full bg-white border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none transition-all"
                              required
                            />
                          </div>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveTaskRow(task.id)}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer shrink-0 active:scale-90 duration-100"
                            title="Delete task row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Bottom Section: Total Quantities */}
                <div className="p-5 bg-indigo-50/40 border border-indigo-100 rounded-3xl space-y-4">
                  <div className="text-left">
                    <h4 className="text-xs font-extrabold text-indigo-800 uppercase tracking-wider">Total Distribution Counts For Selected Date</h4>
                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Specify content quantities to be sent to Harleen.</p>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Post Count</label>
                      <input
                        type="number"
                        value={postsCount}
                        readOnly
                        className="bg-slate-100/80 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-500 cursor-not-allowed select-none outline-none transition-all"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Reel Count</label>
                      <input
                        type="number"
                        value={reelsCount}
                        readOnly
                        className="bg-slate-100/80 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-500 cursor-not-allowed select-none outline-none transition-all"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Story Count</label>
                      <input
                        type="number"
                        value={storiesCount}
                        readOnly
                        className="bg-slate-100/80 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-500 cursor-not-allowed select-none outline-none transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Main Action Buttons with on-click and hover animations */}
                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="submit"
                    className="group flex-1 bg-slate-900 hover:bg-black text-white font-black py-4 rounded-2xl shadow-lg shadow-slate-900/10 active:scale-95 hover:scale-[1.01] hover:-translate-y-0.5 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    <Send className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-2" />
                    <span className="transition-transform duration-300 group-hover:translate-x-2">Compile & Send To Harleen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearForm}
                    className="group sm:w-48 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 font-bold py-4 rounded-2xl active:scale-95 hover:scale-[1.01] hover:-translate-y-0.5 transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer text-sm"
                  >
                    <RefreshCw className="w-4 h-4 transition-transform duration-300 group-hover:-translate-x-2" />
                    <span className="transition-transform duration-300 group-hover:translate-x-2">Reset Form</span>
                  </button>
                </div>

              </form>
            </section>

            {/* Monthly Report Export Card */}
            <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100">
                <Download className="w-4 h-4 text-indigo-600" />
                <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                  Monthly Report Export
                </h3>
              </div>

              <p className="text-xs text-slate-400 font-semibold mb-6">
                Query logged distribution batches and download a stylized Excel (.xlsx) report for any month.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
                {/* Month Dropdown */}
                <div className="flex-1 flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Month</label>
                  <select
                    value={reportMonth}
                    onChange={(e) => setReportMonth(parseInt(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-700 outline-none transition-all cursor-pointer"
                  >
                    <option value={1}>January</option>
                    <option value={2}>February</option>
                    <option value={3}>March</option>
                    <option value={4}>April</option>
                    <option value={5}>May</option>
                    <option value={6}>June</option>
                    <option value={7}>July</option>
                    <option value={8}>August</option>
                    <option value={9}>September</option>
                    <option value={10}>October</option>
                    <option value={11}>November</option>
                    <option value={12}>December</option>
                  </select>
                </div>

                {/* Year Dropdown */}
                <div className="w-32 flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select Year</label>
                  <select
                    value={reportYear}
                    onChange={(e) => setReportYear(parseInt(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-700 outline-none transition-all cursor-pointer"
                  >
                    <option value={2025}>2025</option>
                    <option value={2026}>2026</option>
                    <option value={2027}>2027</option>
                    <option value={2028}>2028</option>
                    <option value={2029}>2029</option>
                    <option value={2030}>2030</option>
                  </select>
                </div>

                {/* Download Button */}
                <button
                  type="button"
                  onClick={() => handleDownloadMonthlyReport(reportMonth, reportYear)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 px-6 rounded-xl text-xs active:scale-95 hover:scale-[1.02] transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-indigo-600/10 shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Report</span>
                </button>
              </div>
            </div>

          </div>

          {/* Right Column: Client registry and sorting filters sidebar (col-span-1) */}
          <div className="lg:col-span-1">
            <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm flex flex-col min-h-[580px]">
              <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                <h3 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-600" />
                  Client Sorting Filters
                </h3>
                <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-full">
                  {filteredClientsList.length} Total
                </span>
              </div>

              {/* Search Input */}
              <div className="relative mb-3">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search client handle..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 rounded-xl pl-9 pr-4 py-2 text-xs font-semibold outline-none transition-all"
                />
                {clientSearch && (
                  <button
                    onClick={() => setClientSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Filter Toggle Buttons */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-4 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setClientFilterType('ALL')}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                    clientFilterType === 'ALL'
                      ? 'bg-white text-slate-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setClientFilterType('ODD')}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                    clientFilterType === 'ODD'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Odd
                </button>
                <button
                  type="button"
                  onClick={() => setClientFilterType('EVEN')}
                  className={`py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                    clientFilterType === 'EVEN'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Even
                </button>
              </div>

              {/* Scrollable Client List */}
              <div className="flex-1 overflow-y-auto pr-1 space-y-2 max-h-[360px]">
                {filteredClients.length === 0 ? (
                  <div className="py-8 text-center text-xs font-semibold text-slate-400">
                    No clients match criteria
                  </div>
                ) : (
                  filteredClients.map(c => {
                    const isOdd = isClientNameOdd(c.name);
                    return (
                      <div
                        key={c.id}
                        className={`w-full flex items-center justify-between pl-3 pr-2 py-1.5 rounded-xl border text-left transition-all hover:translate-x-1 ${
                          isOdd
                            ? 'bg-purple-50/30 border-purple-100 hover:border-purple-200 text-purple-900'
                            : 'bg-sky-50/30 border-sky-100 hover:border-sky-200 text-sky-900'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectClientFromList(c.name)}
                          className="flex-1 min-w-0 flex items-center justify-between text-left cursor-pointer active:scale-[0.98] outline-none"
                        >
                          <span className="text-xs font-bold truncate">@{c.name}</span>
                          <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full mr-2 shrink-0 ${
                            isOdd
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}>
                            {isOdd ? 'Odd' : 'Even'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClient(c.id, c.name)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer shrink-0 active:scale-90"
                          title={`Remove ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              
              {/* Quick stats at bottom */}
              <div className="pt-3 border-t border-slate-100 mt-4 text-[10px] text-slate-400 font-bold flex justify-between">
                <span>Odd: {filteredClientsList.filter(c => isClientNameOdd(c.name)).length}</span>
                <span>Even: {filteredClientsList.filter(c => !isClientNameOdd(c.name)).length}</span>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* --- Toast notification popup --- */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs font-bold px-6 py-3.5 rounded-full shadow-2xl transition-all duration-300 z-50 flex items-center gap-2 select-none">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* --- Client Creation Modal --- */}
      {showClientModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-100 shadow-xl max-w-sm w-full p-6 relative animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setShowClientModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            
            <h3 className="text-base font-extrabold text-slate-800 mb-4 flex items-center gap-1.5">
              <FolderPlus className="w-5 h-5 text-indigo-600" />
              Register New Client
            </h3>

            <form onSubmit={handleCreateClient} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">Client Page Handle</label>
                <input
                  type="text"
                  placeholder="e.g. STARBUCKS"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-600 focus:ring-4 focus:ring-indigo-600/10 rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 outline-none"
                  required
                  autoFocus
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Create Client
                </button>
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
