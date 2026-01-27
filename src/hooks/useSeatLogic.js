import { useCallback } from 'react';

export function useSeatLogic() {
    const solveArrangement = useCallback((students, seats, fixedAssignments, rules, designations, lastAssignments, options) => {
        const seatMap = {};
        seats.forEach(s => seatMap[s.id] = s);

        const yValues = [...new Set(seats.map(s => s.y))].sort((a, b) => a - b);
        const uniqueRows = [];
        if (yValues.length > 0) {
            uniqueRows.push(yValues[0]);
            for (let i = 1; i < yValues.length; i++) {
                if (yValues[i] - uniqueRows[uniqueRows.length - 1] > 40) uniqueRows.push(yValues[i]);
            }
        }

        const getRowIndex = (y) => {
            let closest = 0, minDiff = Math.abs(y - (uniqueRows[0] || 0));
            uniqueRows.forEach((ry, i) => {
                if (Math.abs(y - ry) < minDiff) { minDiff = Math.abs(y - ry); closest = i; }
            });
            return closest;
        };

        const isAdjacent = (s1, s2) => {
            if (!s1 || !s2) return false;
            const dist = Math.sqrt(Math.pow(s1.x - s2.x, 2) + Math.pow(s1.y - s2.y, 2));
            return dist < 155;
        };

        // History optimization
        const prevSeatMap = {};
        Object.entries(lastAssignments || {}).forEach(([sid, s]) => { if (s) prevSeatMap[s.id] = sid; });

        const availableSeatIds = seats.map(s => s.id).filter(sid => !fixedAssignments[sid]);
        const unassignedStudents = students.filter(s => !Object.values(fixedAssignments).some(fs => fs.id === s.id));

        const MAX_RETRIES = 3000; // 보장성을 위해 루프 횟수 대폭 증가
        let bestResult = null;
        let minViolations = Infinity;

        // Pre-convert rules to sets for speed
        const forceFirstNames = new Set(rules.forceFirstRow || []);
        const forceFrontNames = new Set(rules.forceFrontRow || []);
        const noBackNames = new Set(rules.noBackRow || []);

        // Pre-calculate row index for all available seats
        const availableSeats = availableSeatIds.map(sid => ({
            id: sid,
            ...seatMap[sid],
            rowIdx: getRowIndex(seatMap[sid].y)
        }));

        const lastRowIdx = uniqueRows.length - 1;

        // Pre-process rules for performance
        const processedAvoidPairs = (rules.avoidPairs || []).map(p => p.split(',').map(n => n.trim()));
        const processedForcePairs = (rules.forcePairs || []).map(p => {
            const names = p.includes(',') ? p.split(',').map(n => n.trim()) : p.split('♥').map(n => n.trim());
            return names;
        }).filter(n => n.length >= 2);

        for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            const currentAssignments = { ...fixedAssignments };

            // 1. 우선순위 배치: 제약 조건이 있는 학생들을 먼저 처리 (Guided Placement)
            const studentsToAssign = [...unassignedStudents].sort((a, b) => {
                const getPriority = (s) => {
                    if (forceFirstNames.has(s.name)) return 4;
                    if (forceFrontNames.has(s.name)) return 3;
                    if (noBackNames.has(s.name)) return 2;
                    return 1;
                };
                return getPriority(b) - getPriority(a) || Math.random() - 0.5;
            });

            const seatsRemaining = [...availableSeats].sort(() => Math.random() - 0.5);
            const tempAssignment = {};
            const failedToPlace = [];

            for (const s of studentsToAssign) {
                const isFirst = forceFirstNames.has(s.name);
                const isFront = forceFrontNames.has(s.name);
                const isNoBack = noBackNames.has(s.name);

                let matchedIdx = seatsRemaining.findIndex(seat => {
                    const des = designations[seat.id];
                    const genderOk = !des || des === s.gender;
                    if (!genderOk) return false;

                    if (isFirst) return seat.rowIdx === 0;
                    if (isFront) return seat.rowIdx <= 1;
                    if (isNoBack) return seat.rowIdx !== lastRowIdx;
                    return true;
                });

                if (matchedIdx === -1) {
                    matchedIdx = seatsRemaining.findIndex(seat => {
                        const des = designations[seat.id];
                        return !des || des === s.gender;
                    });
                }

                if (matchedIdx !== -1) {
                    const seat = seatsRemaining.splice(matchedIdx, 1)[0];
                    tempAssignment[seat.id] = s;
                } else {
                    failedToPlace.push(s);
                }
            }

            // 완전 배치가 실패해도 시도는 계속하되, bestResult를 업데이트하여 최소한의 결과라도 반환
            Object.assign(currentAssignments, tempAssignment);

            let violations = (failedToPlace.length * 5000); // 배치 실패에 아주 큰 벌점
            const entries = Object.entries(currentAssignments);

            for (let i = 0; i < entries.length; i++) {
                const [sid, student] = entries[i];
                if (!student) continue;
                const seat = seatMap[sid];
                if (!seat) continue;
                const rowIdx = getRowIndex(seat.y);

                if (forceFirstNames.has(student.name) && rowIdx !== 0) violations += 1000;
                if (forceFrontNames.has(student.name) && rowIdx > 1) violations += 800;
                if (noBackNames.has(student.name) && rowIdx === lastRowIdx) violations += 800;

                if (options.avoidPrevSeat && prevSeatMap[student.id] === sid) violations += 30;

                for (let j = i + 1; j < entries.length; j++) {
                    const [oSid, oStudent] = entries[j];
                    if (!oStudent) continue;
                    const oSeat = seatMap[oSid];
                    if (!oSeat) continue;

                    if (isAdjacent(seat, oSeat)) {
                        const isAvoid = processedAvoidPairs.some(ap => ap.includes(student.name) && ap.includes(oStudent.name));
                        if (isAvoid) violations += 2000;

                        if (options.autoGenderMix && student.gender === oStudent.gender) {
                            violations += (Math.abs(seat.y - oSeat.y) < 40) ? 300 : 50;
                        }

                        if (options.avoidPrevPartner) {
                            const p1id = student.id; const p2id = oStudent.id;
                            const s1Prev = prevSeatMap[p1id]; const s2Prev = prevSeatMap[p2id];
                            if (s1Prev && s2Prev && seatMap[s1Prev] && seatMap[s2Prev] && isAdjacent(seatMap[s1Prev], seatMap[s2Prev])) {
                                violations += 80;
                            }
                        }
                    }
                }
            }

            processedForcePairs.forEach(names => {
                const s1Entry = entries.find(e => e[1]?.name === names[0]);
                const s2Entry = entries.find(e => e[1]?.name === names[1]);
                if (s1Entry && s2Entry) {
                    if (!isAdjacent(seatMap[s1Entry[0]], seatMap[s2Entry[0]])) violations += 1500;
                } else {
                    violations += 1000; // 한 명이라도 배치가 안 된 경우 벌점
                }
            });

            if (violations === 0) return currentAssignments;
            if (violations < minViolations) {
                minViolations = violations;
                bestResult = { ...currentAssignments };
            }
        }

        return bestResult || fixedAssignments;
    }, []);

    return { solveArrangement };
}
