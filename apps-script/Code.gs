/**
 * 放山豬入山放養計畫 2026→2027｜報到登錄與裝備完成度追蹤 Apps Script
 * 部署方式：
 * 1. 新增一份 Google 試算表 → 點選上方「擴充功能」→「Apps Script」
 * 2. 清空預設內容，完整貼上本檔案程式碼並儲存
 * 3. 右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 4. 授權後複製產生的「網頁應用程式網址」（結尾為 /exec）
 * 5. 貼回 index.html 的 TRACKING_ENDPOINT 即可啟用
 */

const SHEET_SUMMARY = "報到總表";
const SHEET_DASHBOARD = "統計儀表板";
const SHEET_LOG = "異動紀錄";
const SHEET_MANAGERS = "店長權限表";
const SHEET_SAFETY_LOG = "安全回報紀錄";
const SHEET_SAFETY_DASH = "安全回報總覽";
const TIMEZONE = "Asia/Taipei";

const TEAMS = [
  "台北放山豬",
  "宜蘭放山豬",
  "新竹放山豬",
  "台中放山豬",
  "不分區放山豬"
];

const SAFETY_SLOTS = [
  { id: "S1", label: "S1 開村前", due: "2026-12-31 11:00" },
  { id: "S2", label: "S2 烤肉前", due: "2026-12-31 16:30" },
  { id: "S3", label: "S3 進場前", due: "2026-12-31 21:00" },
  { id: "S4", label: "S4 倒數後", due: "2027-01-01 00:30" },
  { id: "S5", label: "S5 晨間收帳", due: "2027-01-01 09:00" },
  { id: "S6", label: "S6 賦歸前", due: "2027-01-01 13:00" }
];

function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  return digest.map(b => ((b < 0 ? b + 256 : b).toString(16)).padStart(2, "0")).join("");
}

function writeSafetyDashFormulas_(safetyDash) {
  TEAMS.forEach((team, idx) => {
    const r = idx + 2;
    safetyDash.getRange(r, 1).setValue(team).setFontWeight("bold");
    SAFETY_SLOTS.forEach((slot, sIdx) => {
      const c = sIdx + 2;
      const cell = safetyDash.getRange(r, c);
      cell.setFormula(`=IFERROR(INDEX(FILTER(IF('${SHEET_SAFETY_LOG}'!$F$2:$F="需協助","🚨 需協助"&IF('${SHEET_SAFETY_LOG}'!$I$2:$I="","","（"&'${SHEET_SAFETY_LOG}'!$I$2:$I&"）"),IF('${SHEET_SAFETY_LOG}'!$G$2:$G="補打卡","🟡 補打卡","🟢 準時")),'${SHEET_SAFETY_LOG}'!$B$2:$B="${slot.id}",'${SHEET_SAFETY_LOG}'!$D$2:$D=A${r}),COUNTA(FILTER('${SHEET_SAFETY_LOG}'!$B$2:$B,'${SHEET_SAFETY_LOG}'!$B$2:$B="${slot.id}",'${SHEET_SAFETY_LOG}'!$D$2:$D=A${r}))),"🔴 未回報")`);
    });
  });
}

function initSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let summary = ss.getSheetByName(SHEET_SUMMARY);
  if (!summary) {
    summary = ss.insertSheet(SHEET_SUMMARY);
    summary.appendRow([
      "團隊",
      "姓名",
      "裝備進度",
      "完成率(%)",
      "首次報到",
      "最後同步",
      "最後事件",
      "同步次數",
      "環境",
      "裝置碼"
    ]);
    summary.setFrozenRows(1);
    summary.getRange("A1:J1").setFontWeight("bold").setBackground("#214223").setFontColor("#FFFBF0");
  }

  let log = ss.getSheetByName(SHEET_LOG);
  if (!log) {
    log = ss.insertSheet(SHEET_LOG);
    log.appendRow([
      "伺服器時間",
      "事件類型",
      "團隊",
      "姓名",
      "裝備進度",
      "完成率(%)",
      "環境",
      "裝置碼",
      "手機時間"
    ]);
    log.setFrozenRows(1);
    log.getRange("A1:I1").setFontWeight("bold").setBackground("#6E3D1C").setFontColor("#FFFBF0");
  }

  let dash = ss.getSheetByName(SHEET_DASHBOARD);
  if (!dash) {
    dash = ss.insertSheet(SHEET_DASHBOARD);
    dash.getRange("A1:D1").setValues([["團隊", "已登錄人數", "平均裝備完成率(%)", "裝備100%人數"]]);
    dash.getRange("A1:D1").setFontWeight("bold").setBackground("#D96B1B").setFontColor("#FFFBF0");

    TEAMS.forEach((team, idx) => {
      const r = idx + 2;
      dash.getRange(r, 1).setValue(team);
      dash.getRange(r, 2).setFormula(`=COUNTIF('${SHEET_SUMMARY}'!A:A, A${r})`);
      dash.getRange(r, 3).setFormula(`=IFERROR(ROUND(AVERAGEIF('${SHEET_SUMMARY}'!A:A, A${r}, '${SHEET_SUMMARY}'!D:D), 1), 0)`);
      dash.getRange(r, 4).setFormula(`=COUNTIFS('${SHEET_SUMMARY}'!A:A, A${r}, '${SHEET_SUMMARY}'!D:D, 100)`);
    });

    const totalRow = TEAMS.length + 2;
    dash.getRange(totalRow, 1).setValue("合計").setFontWeight("bold");
    dash.getRange(totalRow, 2).setFormula(`=SUM(B2:B${totalRow - 1})`).setFontWeight("bold");
    dash.getRange(totalRow, 3).setFormula(`=IFERROR(ROUND(AVERAGE('${SHEET_SUMMARY}'!D2:D), 1), 0)`).setFontWeight("bold");
    dash.getRange(totalRow, 4).setFormula(`=SUM(D2:D${totalRow - 1})`).setFontWeight("bold");
    dash.getRange(`A${totalRow}:D${totalRow}`).setBackground("#FAF1DB");
    dash.autoResizeColumns(1, 4);
  }

  let managers = ss.getSheetByName(SHEET_MANAGERS);
  if (!managers) {
    managers = ss.insertSheet(SHEET_MANAGERS);
    managers.appendRow(["團隊/分店", "店長姓名", "聯絡電話", "PIN雜湊(SHA-256)", "啟用"]);
    managers.setFrozenRows(1);
    managers.getRange("A1:E1").setFontWeight("bold").setBackground("#1F3A5F").setFontColor("#FFFBF0");
    // 預設種子資料（PIN 預設 2027，上線前可直接在試算表改 PIN 雜湊或明碼欄位）
    const defaultHash = sha256Hex_("2027");
    TEAMS.forEach(team => {
      managers.appendRow([team, `${team}店長`, "", defaultHash, "YES"]);
    });
    managers.autoResizeColumns(1, 5);
  }

  let safetyLog = ss.getSheetByName(SHEET_SAFETY_LOG);
  if (!safetyLog) {
    safetyLog = ss.insertSheet(SHEET_SAFETY_LOG);
    safetyLog.appendRow([
      "伺服器時間",
      "時段ID",
      "時段名稱",
      "團隊/分店",
      "店長姓名",
      "狀態",
      "是否補打卡",
      "手機按下時間",
      "備註",
      "裝置碼",
      "環境"
    ]);
    safetyLog.setFrozenRows(1);
    safetyLog.getRange("A1:K1").setFontWeight("bold").setBackground("#1B5E20").setFontColor("#FFFBF0");
  }

  let safetyDash = ss.getSheetByName(SHEET_SAFETY_DASH);
  if (!safetyDash) {
    safetyDash = ss.insertSheet(SHEET_SAFETY_DASH);
    const header = ["團隊/分店", ...SAFETY_SLOTS.map(s => `${s.label}\n(${s.due.slice(5)})`)];
    safetyDash.getRange(1, 1, 1, header.length).setValues([header]);
    safetyDash.getRange(1, 1, 1, header.length).setFontWeight("bold").setBackground("#B71C1C").setFontColor("#FFFBF0").setWrap(true);
    writeSafetyDashFormulas_(safetyDash);
    safetyDash.setFrozenRows(1);
    safetyDash.autoResizeColumns(1, header.length);
  } else if (String(safetyDash.getRange(2, 2).getFormula() || "").indexOf("COUNTIFS") !== -1) {
    writeSafetyDashFormulas_(safetyDash);
  }

  return { summary, log, dash, managers, safetyLog, safetyDash };
}

function nowTaipei_() {
  return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd HH:mm:ss");
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  try {
    const { summary } = initSheets_();
    const lastRow = summary.getLastRow();
    return jsonOut_({
      ok: true,
      service: "wild-boar-camp-2027-tracker",
      totalDevices: Math.max(0, lastRow - 1),
      updatedAt: nowTaipei_()
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function verifyManager_(managersSheet, team, pinOrHash) {
  const lastRow = managersSheet.getLastRow();
  if (lastRow < 2) return null;
  const rows = managersSheet.getRange(2, 1, lastRow - 1, 5).getValues();
  const inputRaw = String(pinOrHash || "").trim();
  const inputHash = /^[a-f0-9]{64}$/i.test(inputRaw) ? inputRaw.toLowerCase() : sha256Hex_(inputRaw);
  for (let i = 0; i < rows.length; i++) {
    const [rTeam, rName, rPhone, rPinHash, rEnabled] = rows[i];
    if (String(rTeam).trim() !== team) continue;
    const enabledNorm = String(rEnabled == null ? "" : rEnabled).trim().toUpperCase();
    if (rEnabled === false || ["NO", "FALSE", "0", "否"].includes(enabledNorm)) continue;
    const stored = String(rPinHash || "").trim();
    if (!stored) continue;
    const storedHash = /^[a-f0-9]{64}$/i.test(stored) ? stored.toLowerCase() : sha256Hex_(stored);
    if (storedHash === inputHash) {
      return { team: String(rTeam).trim(), managerName: String(rName || `${team}店長`).trim(), pinHash: storedHash };
    }
  }
  return null;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);
    const action = String(data.action || "track").trim();

    if (action === "manager_login") {
      const team = String(data.team || "").trim();
      const pin = String(data.pin || "").trim();
      if (!team || !pin) {
        return jsonOut_({ ok: false, error: "請選擇團隊並輸入 PIN 碼" });
      }
      const { managers, safetyLog } = initSheets_();
      const mgr = verifyManager_(managers, team, pin);
      if (!mgr) {
        return jsonOut_({ ok: false, error: "PIN 碼錯誤或該團隊尚未啟用" });
      }
      const checkedSlots = {};
      const sLast = safetyLog.getLastRow();
      if (sLast >= 2) {
        const sRows = safetyLog.getRange(2, 1, sLast - 1, 9).getValues();
        for (let i = 0; i < sRows.length; i++) {
          if (String(sRows[i][3]).trim() === mgr.team) {
            const rawTime = sRows[i][0];
            const formattedTime = (rawTime instanceof Date)
              ? Utilities.formatDate(rawTime, TIMEZONE, "yyyy-MM-dd HH:mm:ss")
              : String(rawTime || "").trim();
            checkedSlots[String(sRows[i][1]).trim()] = {
              serverTime: formattedTime,
              status: String(sRows[i][5] || "安全").trim(),
              lateFlag: String(sRows[i][6] || "準時").trim(),
              note: String(sRows[i][8] || "").trim()
            };
          }
        }
      }
      return jsonOut_({
        ok: true,
        team: mgr.team,
        managerName: mgr.managerName,
        pinHash: mgr.pinHash,
        slots: SAFETY_SLOTS,
        checkedSlots
      });
    }

    if (action === "safety_checkin") {
      const team = String(data.team || "").trim();
      const pinHash = String(data.pinHash || data.pin || "").trim();
      const slotId = String(data.slotId || "").trim();
      const isLate = Boolean(data.isLate);
      const status = String(data.status || "安全").trim() === "需協助" ? "需協助" : "安全";
      const clientTime = String(data.clientTime || "").trim().slice(0, 40);
      const note = String(data.note || "").trim().slice(0, 120);
      const deviceId = String(data.deviceId || "").trim().slice(0, 64);
      const source = String(data.source || "Browser").trim().slice(0, 20);
      const slot = SAFETY_SLOTS.find(s => s.id === slotId);
      if (!team || !pinHash || !slot) {
        return jsonOut_({ ok: false, error: "缺少必要參數或時段無效" });
      }
      if (status === "需協助" && !note) {
        return jsonOut_({ ok: false, error: "回報需協助時請填寫簡短狀況說明" });
      }
      const { managers, safetyLog } = initSheets_();
      const mgr = verifyManager_(managers, team, pinHash);
      if (!mgr) {
        return jsonOut_({ ok: false, error: "身份驗證失敗，請重新登入店長身份" });
      }
      const serverTime = nowTaipei_();
      const lateLabel = isLate ? "補打卡" : "準時";
      safetyLog.appendRow([
        serverTime,
        slot.id,
        slot.label,
        mgr.team,
        mgr.managerName,
        status,
        lateLabel,
        clientTime,
        note,
        deviceId,
        source
      ]);
      return jsonOut_({
        ok: true,
        serverTime,
        slotId: slot.id,
        status,
        lateFlag: lateLabel,
        note
      });
    }

    const deviceId = String(data.deviceId || "").trim().slice(0, 64);
    const name = String(data.name || "").trim().slice(0, 30);
    const team = String(data.team || "").trim().slice(0, 30);
    const gearDone = Number(data.gearDone || 0);
    const gearTotal = Number(data.gearTotal || 35);
    const gearPct = Number(data.gearPct || 0);
    const eventType = String(data.eventType || "開啟手冊").trim().slice(0, 20);
    const source = String(data.source || "Browser").trim().slice(0, 20);
    const clientTime = String(data.clientTime || "").trim().slice(0, 40);

    if (!deviceId || !name || !team) {
      return jsonOut_({ ok: false, error: "missing required fields" });
    }

    const { summary, log } = initSheets_();
    const serverTime = nowTaipei_();
    const progressText = `${gearDone}/${gearTotal}`;

    // 1. 寫入異動紀錄（保留完整歷史）
    log.appendRow([
      serverTime,
      eventType,
      team,
      name,
      progressText,
      gearPct,
      source,
      deviceId,
      clientTime
    ]);

    // 2. 更新報到總表（同一裝置碼自動覆寫更新，不重複洗版）
    const lastRow = summary.getLastRow();
    let targetRow = -1;
    let firstCheckin = serverTime;
    let syncCount = 1;

    if (lastRow >= 2) {
      const ids = summary.getRange(2, 10, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim() === deviceId) {
          targetRow = i + 2;
          firstCheckin = summary.getRange(targetRow, 5).getValue() || serverTime;
          const prevCount = Number(summary.getRange(targetRow, 8).getValue() || 0);
          syncCount = prevCount + 1;
          break;
        }
      }
    }

    const rowValues = [[
      team,
      name,
      progressText,
      gearPct,
      firstCheckin,
      serverTime,
      eventType,
      syncCount,
      source,
      deviceId
    ]];

    if (targetRow > 0) {
      summary.getRange(targetRow, 1, 1, 10).setValues(rowValues);
    } else {
      summary.appendRow(rowValues[0]);
    }

    return jsonOut_({
      ok: true,
      serverTime,
      eventType,
      syncCount,
      updated: targetRow > 0
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
