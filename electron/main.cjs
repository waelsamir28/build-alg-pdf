const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');

const APP_LICENSE_NAME = 'ALG - PDF STUDIO';
const TRIAL_TOTAL_DAYS = 10;
const MASTER_SALT = 'ALG-PDF-STUDIO::WAEL-ELGAMAL::2026::V1::MASTER-KEY';

let mainWindow = null;

function hmacSha256Hex(key, message) {
  return crypto
    .createHmac('sha256', key)
    .update(message, 'utf8')
    .digest('hex')
    .toUpperCase();
}

function normalizeHardwareId(rawId) {
  return String(rawId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function formatHardwareIdFromRaw(rawMachineId) {
  const hash = hmacSha256Hex('ALG-HWID-SALT-2026', String(rawMachineId).trim().toUpperCase());
  return `HW-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}`;
}

function generateActivationKey(hardwareId, appName = APP_LICENSE_NAME) {
  const cleanHwid = normalizeHardwareId(hardwareId);
  const cleanApp = appName.trim().toUpperCase();
  const payload = `${cleanHwid}|${cleanApp}|LIFETIME_LICENSE_V1`;
  const digest = hmacSha256Hex(MASTER_SALT, payload);
  return `ALG-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}-${digest.slice(12, 16)}`;
}

function verifyActivationKey(hardwareId, inputKey, appName = APP_LICENSE_NAME) {
  if (!hardwareId || !inputKey) return false;
  const expected = generateActivationKey(hardwareId, appName).replace(/[^A-Z0-9]/g, '');
  const provided = String(inputKey).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

function getStableHardwareId() {
  let raw = '';
  try {
    const { machineIdSync } = require('node-machine-id');
    raw = machineIdSync(true);
  } catch {
    // Fallback to Windows Motherboard / CPU UUID
    if (process.platform === 'win32') {
      try {
        const out = execSync(
          'powershell -NoProfile -Command "(Get-CimInstance -ClassName Win32_ComputerSystemProduct).UUID"',
          { encoding: 'utf8', timeout: 4000 }
        ).trim();
        if (out && out.length > 8) raw = out;
      } catch {
        // secondary fallback
      }
      if (!raw) {
        try {
          const out = execSync('wmic csproduct get uuid', { encoding: 'utf8', timeout: 4000 })
            .split('\n')[1]
            ?.trim();
          if (out) raw = out;
        } catch {
          // ignore
        }
      }
    }
  }
  if (!raw) {
    raw = `${os.hostname()}|${os.platform()}|${os.arch()}|${os.cpus()[0]?.model || 'CPU'}`;
  }
  return formatHardwareIdFromRaw(raw);
}

// --- Encrypted Trial Storage (AES-256-GCM bound to Hardware ID) ---
function getLicenseFilePath() {
  return path.join(app.getPath('userData'), 'alg-license.dat');
}

function getSeqFilePath() {
  return path.join(app.getPath('userData'), 'alg-seq.json');
}

function getPresetsFilePath() {
  return path.join(app.getPath('userData'), 'alg-print-presets.json');
}

function deriveEncryptionKey(hwid) {
  return crypto.createHash('sha256').update(`${MASTER_SALT}::${hwid}`).digest();
}

function writeEncryptedLicense(hwid, data) {
  const key = deriveEncryptionKey(hwid);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify(data);
  const enc = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const combined = Buffer.concat([iv, tag, enc]).toString('base64');
  fs.writeFileSync(getLicenseFilePath(), combined, 'utf8');
}

function readEncryptedLicense(hwid) {
  const filePath = getLicenseFilePath();
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = Buffer.from(fs.readFileSync(filePath, 'utf8'), 'base64');
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const enc = raw.subarray(28);
    const key = deriveEncryptionKey(hwid);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted);
  } catch {
    return { tampered: true };
  }
}

function formatArabicDate(ts) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function getLicenseState() {
  const hwid = getStableHardwareId();
  const now = Date.now();
  let rec = readEncryptedLicense(hwid);

  if (rec && rec.tampered) {
    return {
      status: 'tampered',
      hardwareId: hwid,
      appName: APP_LICENSE_NAME,
      daysRemaining: 0,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: 'غير صالح',
      expiryDate: 'تم رصد تعديل في ملف الترخيص',
    };
  }

  if (!rec) {
    rec = { hardwareId: hwid, installTs: now, lastSeenTs: now };
    writeEncryptedLicense(hwid, rec);
  }

  if (rec.activationKey && verifyActivationKey(hwid, rec.activationKey, APP_LICENSE_NAME)) {
    return {
      status: 'activated',
      hardwareId: hwid,
      appName: APP_LICENSE_NAME,
      daysRemaining: 9999,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: formatArabicDate(rec.installTs),
      expiryDate: 'مدى الحياة',
      activationKey: rec.activationKey,
      activatedAt: formatArabicDate(rec.activatedAt || now),
    };
  }

  // Anti-clock rollback protection (> 15 mins backwards)
  if (now < rec.lastSeenTs - 15 * 60 * 1000) {
    return {
      status: 'tampered',
      hardwareId: hwid,
      appName: APP_LICENSE_NAME,
      daysRemaining: 0,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: formatArabicDate(rec.installTs),
      expiryDate: 'تم رصد تعديل في تاريخ النظام',
    };
  }

  if (now > rec.lastSeenTs) {
    rec.lastSeenTs = now;
    writeEncryptedLicense(hwid, rec);
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const expiryTs = rec.installTs + TRIAL_TOTAL_DAYS * msPerDay;
  const daysRemaining = Math.max(0, Math.ceil((expiryTs - now) / msPerDay));

  return {
    status: daysRemaining > 0 ? 'trial' : 'expired',
    hardwareId: hwid,
    appName: APP_LICENSE_NAME,
    daysRemaining,
    trialTotalDays: TRIAL_TOTAL_DAYS,
    installDate: formatArabicDate(rec.installTs),
    expiryDate: formatArabicDate(expiryTs),
  };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#090d16',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      plugins: true,
    },
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

// --- IPC Handlers ---
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize-toggle', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:is-maximized', () => Boolean(mainWindow?.isMaximized()));

ipcMain.handle('license:get-hwid', () => getStableHardwareId());
ipcMain.handle('license:get-state', () => getLicenseState());
ipcMain.handle('license:activate', (_, inputKey) => {
  const hwid = getStableHardwareId();
  const cleanKey = String(inputKey || '').trim().toUpperCase();
  if (!verifyActivationKey(hwid, cleanKey, APP_LICENSE_NAME)) {
    return {
      ok: false,
      error: 'كود التفعيل غير مطابق لكود الجهاز الحالي. تواصل مع الدعم الفني للحصول على كود صحيح.',
      state: getLicenseState(),
    };
  }
  const existing = readEncryptedLicense(hwid);
  const now = Date.now();
  const updated = {
    hardwareId: hwid,
    installTs: existing && !existing.tampered ? existing.installTs : now,
    lastSeenTs: now,
    activationKey: cleanKey,
    activatedAt: now,
  };
  writeEncryptedLicense(hwid, updated);
  return { ok: true, state: getLicenseState() };
});

ipcMain.handle('print:get-printers', async () => {
  if (!mainWindow) return [];
  try {
    return await mainWindow.webContents.getPrintersAsync();
  } catch {
    return [];
  }
});

ipcMain.handle('print:pdf', async (_, pdfBytes, settings, jobTitle) => {
  const tempPath = path.join(os.tmpdir(), `alg-print-${Date.now()}.pdf`);
  let printWin = null;
  try {
    fs.writeFileSync(tempPath, Buffer.from(pdfBytes));
    printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        plugins: true,
        contextIsolation: true,
      },
    });
    await printWin.loadURL(`file://${tempPath}`);

    const duplexMode =
      settings.duplex === 'longEdge'
        ? 'longEdge'
        : settings.duplex === 'shortEdge'
        ? 'shortEdge'
        : 'simplex';

    await new Promise((resolve, reject) => {
      printWin.webContents.print(
        {
          silent: true,
          deviceName: settings.printerName || undefined,
          copies: Math.max(1, settings.copies || 1),
          color: settings.colorMode !== 'grayscale',
          duplexMode,
          printBackground: true,
          header: jobTitle || APP_LICENSE_NAME,
        },
        (success, failureReason) => {
          if (success) resolve(true);
          else reject(new Error(failureReason || 'فشل إرسال أمر الطباعة.'));
        }
      );
    });

    return {
      ok: true,
      message: `تم إرسال "${jobTitle || 'المستند'}" بنجاح إلى الطابعة "${settings.printerName}".`,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    if (printWin && !printWin.isDestroyed()) printWin.close();
    setTimeout(() => {
      try {
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
      } catch {
        // ignore
      }
    }, 10000);
  }
});

ipcMain.handle('file:next-seq', () => {
  let next = 1;
  try {
    if (fs.existsSync(getSeqFilePath())) {
      const data = JSON.parse(fs.readFileSync(getSeqFilePath(), 'utf8'));
      next = (Number(data.counter) || 0) + 1;
    }
    fs.writeFileSync(getSeqFilePath(), JSON.stringify({ counter: next }), 'utf8');
  } catch {
    next = Math.floor(Date.now() % 1000);
  }
  return next;
});

ipcMain.handle('file:save-dialog', async (_, bytes, suggestedName, extension, filterName) => {
  if (!mainWindow) return { ok: false, error: 'النافذة غير جاهزة' };
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'حفظ الملف — ALG - PDF STUDIO',
    defaultPath: path.join(app.getPath('documents'), suggestedName),
    filters: [{ name: filterName || 'ملف PDF', extensions: [extension || 'pdf'] }],
  });
  if (result.canceled || !result.filePath) {
    return { ok: false, canceled: true };
  }
  try {
    fs.writeFileSync(result.filePath, Buffer.from(bytes));
    return { ok: true, path: result.filePath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('presets:get', () => {
  try {
    if (fs.existsSync(getPresetsFilePath())) {
      return JSON.parse(fs.readFileSync(getPresetsFilePath(), 'utf8'));
    }
  } catch {
    // ignore
  }
  return [];
});

ipcMain.handle('presets:save', (_, presets) => {
  try {
    fs.writeFileSync(getPresetsFilePath(), JSON.stringify(presets, null, 2), 'utf8');
  } catch {
    // ignore
  }
});

ipcMain.handle('shell:open-external', async (_, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
