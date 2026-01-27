/**
 * 스프레드시트 객체를 가져오는 헬퍼 함수
 * 1. 파라미터로 ssId가 넘어오면 해당 시트를 엽니다.
 * 2. 파라미터가 없으면 스크립트가 실행 중인 현재 시트(Active)를 가져옵니다.
 */
function getSS(e) {
    const ssId = e && e.parameter && e.parameter.ssId;
    if (ssId) {
        return SpreadsheetApp.openById(ssId);
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss) return ss;

    throw new Error("스프레드시트 ID를 찾을 수 없습니다. (ssId 파라미터 누락 혹은 바인딩되지 않음)");
}

function doGet(e) {
    try {
        const action = e.parameter.action;
        const ss = getSS(e); // 동적으로 시트 획득

        if (action === 'getAllData') {
            const students = getStudents(ss, true);
            const hiddenRules = getHiddenRules(ss, true);
            return createJsonResponse({ students, hiddenRules });
        } else if (action === 'listHistorySheets') {
            const sheets = ss.getSheets().map(s => s.getName()).filter(name => name.includes('저장시 결과보관') && name !== '저장시 결과보관');
            return createJsonResponse(sheets);
        } else if (action === 'loadHistorySheet') {
            return loadHistorySheet(ss, e.parameter.sheetName);
        }
        return createJsonResponse({ status: 'error', message: 'Unknown action: ' + action });
    } catch (err) {
        return createJsonResponse({ status: 'error', message: err.toString() });
    }
}

function doPost(e) {
    try {
        const data = JSON.parse(e.postData.contents);
        const action = data.action;
        // POST 요청에서도 ssId를 데이터에 포함해 보내면 openById로 열 수 있습니다.
        const ssId = data.ssId;
        const ss = ssId ? SpreadsheetApp.openById(ssId) : SpreadsheetApp.getActiveSpreadsheet();

        if (action === 'saveToSheet' || action === 'saveArrangement') {
            return saveToSheet(ss, data.payload);
        }
        return createJsonResponse({ status: 'error', message: 'Unknown action' });
    } catch (err) {
        return createJsonResponse({ status: 'error', message: err.toString() });
    }
}

function createJsonResponse(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 이후 모든 함수에 ss 객체를 인자로 전달하도록 수정
function getStudents(ss, returnObject = false) {
    const sheet = ss.getSheetByName('학생명렬') || ss.getSheets()[0];
    const data = sheet.getDataRange().getValues();
    const students = [];
    for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (!row[1]) continue;
        students.push({ id: row[1], name: row[2], gender: row[3], details: row[4], note: row[5] });
    }
    return returnObject ? students : createJsonResponse(students);
}

function getHiddenRules(ss, returnObject = false) {
    const sheet = ss.getSheetByName('hidden') || ss.getSheets()[0];
    const data = sheet.getDataRange().getValues();
    const rules = { avoidPairs: [], forcePairs: [], noBackRow: [], forceFrontRow: [], forceFirstRow: [] };
    for (let i = 1; i < data.length; i++) {
        const row = data[i];
        if (row[0]) rules.avoidPairs.push(row[0]);
        if (row[1]) rules.forcePairs.push(row[1]);
        if (row[2]) rules.noBackRow.push(row[2]);
        if (row[3]) rules.forceFrontRow.push(row[3]);
    }
    return returnObject ? rules : createJsonResponse(rules);
}

function saveToSheet(ss, payload) {
    const now = new Date();
    const timeStr = Utilities.formatDate(now, "GMT+9", "MM.dd HH:mm");
    const sheetName = `${timeStr} 저장시 결과보관`;

    let sheet = ss.getSheetByName(sheetName);
    if (sheet) ss.deleteSheet(sheet);
    sheet = ss.insertSheet(sheetName);

    const headers = ['좌석ID', '학생이름', '학생번호', '성별', '고정여부'];
    sheet.appendRow(headers);

    const rows = payload.assignments.map(a => [
        a.seatId, a.studentName, a.studentId, a.gender, a.isFixed ? '고정' : '일반'
    ]);

    if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
    }

    sheet.getRange(1, 1, 1, headers.length).setBackground('#f3f4f6').setFontWeight('bold');
    return createJsonResponse({ status: 'success', sheetName });
}

function loadHistorySheet(ss, sheetName) {
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return createJsonResponse({ status: 'error', message: 'Sheet not found' });
    const data = sheet.getDataRange().getValues();
    const assignments = [];
    for (let i = 1; i < data.length; i++) {
        const row = data[i];
        assignments.push({ seatId: row[0], studentName: row[1], studentId: row[2], gender: row[3], isFixed: row[4] === '고정' });
    }
    return createJsonResponse(assignments);
}