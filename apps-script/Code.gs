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
const TIMEZONE = "Asia/Taipei";

const TEAMS = [
  "台北放山豬",
  "宜蘭放山豬",
  "新竹放山豬",
  "台中放山豬",
  "不分區放山豬"
];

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

  return { summary, log, dash };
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

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    const data = JSON.parse(raw);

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
