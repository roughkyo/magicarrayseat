const API_URL = import.meta.env.VITE_API_URL;
const SHEET_ID = import.meta.env.VITE_SHEET_ID;

export const api = {
    async getAllData() {
        try {
            const response = await fetch(`${API_URL}?action=getAllData&ssId=${SHEET_ID}`);
            return await response.json();
        } catch (error) {
            console.error("API Fetch Error:", error);
            return { students: [], hiddenRules: { avoidPairs: [], forcePairs: [], noBackRow: [], forceFrontRow: [], forceFirstRow: [] } };
        }
    },

    async saveToSheet(assignments) {
        try {
            const entries = Object.entries(assignments);

            // seatId(좌석번호)를 기준으로 오름차순 정렬 (기존: 학생번호 기준 -> 시트번호 기준)
            entries.sort(([idA], [idB]) => {
                const numA = parseInt(idA.replace(/[^0-9]/g, '')) || 0;
                const numB = parseInt(idB.replace(/[^0-9]/g, '')) || 0;
                return numA - numB;
            });

            const payload = {
                assignments: entries.map(([sid, student]) => ({
                    seatId: sid,
                    studentName: student.name,
                    studentId: student.id,
                    gender: student.gender,
                    isFixed: false
                }))
            };

            await fetch(API_URL, {
                method: "POST",
                mode: "no-cors",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "saveToSheet", payload, ssId: SHEET_ID })
            });
            return true;
        } catch (error) {
            console.error("API Sheet Save Error:", error);
            return false;
        }
    },

    async listHistory() {
        try {
            const response = await fetch(`${API_URL}?action=listHistorySheets&ssId=${SHEET_ID}`);
            return await response.json();
        } catch (error) {
            console.error("List History Error:", error);
            return [];
        }
    },

    async loadHistory(sheetName) {
        try {
            const response = await fetch(`${API_URL}?action=loadHistorySheet&sheetName=${encodeURIComponent(sheetName)}&ssId=${SHEET_ID}`);
            return await response.json();
        } catch (error) {
            console.error("Load History Error:", error);
            return null;
        }
    }
};
