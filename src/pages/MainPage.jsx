import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable';
import { Link } from 'react-router-dom';
import {
    Save, Wand2, Monitor, Download, LayoutGrid, Users,
    Settings, CircleHelp, Printer, Sparkles, Database, Lock, UserCog, RotateCcw,
    Layers, History, RefreshCw, Scissors, CloudUpload, CloudDownload, Image as ImageIcon,
    Loader2, X, ChevronRight, CheckCircle2
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { motion, useAnimation, AnimatePresence } from 'framer-motion';
import html2canvas from 'html2canvas';

import { SeatCard } from '../components/seat/SeatCard';
import { api } from '../services/api';
import { useSeatLogic } from '../hooks/useSeatLogic';
import { useStore } from '../store';
import { cn } from '../lib/utils';

export default function MainPage() {
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(null); // 'image', 'sheet', 'load'
    const [rules, setRules] = useState({ avoidPairs: [], forcePairs: [], noBackRow: [], forceFrontRow: [], forceFirstRow: [] });
    const [showHistory, setShowHistory] = useState(false);
    const [historyList, setHistoryList] = useState([]);
    const [countdown, setCountdown] = useState(null);
    const [showHelp, setShowHelp] = useState(false);

    // Audio assets
    const tickAudio = useRef(new Audio('https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3'));
    const popAudio = useRef(new Audio('https://assets.mixkit.co/active_storage/sfx/2013/2013-preview.mp3'));
    const explosionAudio = useRef(new Audio('https://assets.mixkit.co/active_storage/sfx/1077/1077-preview.mp3'));

    useEffect(() => {
        [tickAudio, explosionAudio, popAudio].forEach(audioRef => {
            audioRef.current.load();
            audioRef.current.volume = 0.8;
        });
    }, []);

    const canvasRef = useRef(null);
    const mainControls = useAnimation();

    const {
        seats, assignments, setAssignments, fixedSeats, toggleFixedSeat,
        seatDesignations, toggleDesignation, selectedSeatId, setSelectedSeatId, resetLayout,
        options, setOptions, lastAssignments, uncoveredSeats, revealSeat, resetUncovered,
        setStudentCount
    } = useStore();

    const { solveArrangement } = useSeatLogic();

    // Load Data
    useEffect(() => {
        async function init() {
            try {
                setLoading(true);
                const data = await api.getAllData();
                const fetchedStudents = data.students || [];
                setStudents(fetchedStudents);
                setStudentCount(fetchedStudents.length);
                setRules(data.hiddenRules || { avoidPairs: [], forcePairs: [], noBackRow: [], forceFrontRow: [], forceFirstRow: [] });

                // 학생 수에 맞춰 레이아웃 자동 조정 (데이터가 바뀌었을 때만)
                if (seats.length !== fetchedStudents.length) {
                    resetLayout(fetchedStudents.length);
                }
            } catch (e) {
                console.error("Init Error", e);
            } finally {
                setLoading(false);
            }
        }
        init();
    }, []);

    // Initial Sorted Placement (Always sync assignments when seats or students change if empty)
    useEffect(() => {
        if (students.length > 0 && Object.keys(assignments).length === 0 && !loading && seats.length > 0) {
            const initialMap = {};
            const sortedStudents = [...students].sort((a, b) => {
                const numA = parseInt(a.id) || 0;
                const numB = parseInt(b.id) || 0;
                return numA - numB;
            });
            seats.forEach((seat, idx) => {
                if (sortedStudents[idx]) initialMap[seat.id] = sortedStudents[idx];
            });
            setAssignments(initialMap);
        }
    }, [students, seats, assignments, loading]);

    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const newMap = { ...assignments };
            const source = assignments[active.id];
            const target = assignments[over.id];
            if (target) newMap[active.id] = target; else delete newMap[active.id];
            if (source) newMap[over.id] = source; else delete newMap[over.id];
            setAssignments(newMap);
        }
    };

    const handleShuffle = async () => {
        try {
            setLoading(true);

            // 1. 카운트다운 진행 (3, 2, 1)
            for (let i = 3; i > 0; i--) {
                setCountdown(i);
                if (options.useSoundEffects) {
                    const tick = tickAudio.current.cloneNode();
                    tick.volume = 0.7;
                    tick.play().catch(e => { });
                }
                await new Promise(r => setTimeout(r, 1000));
            }
            setCountdown(null);

            resetUncovered();

            // 2. 울트라 화면 흔들림 효과 (더 강력하게)
            mainControls.start({
                x: [-25, 25, -25, 25, -20, 20, -15, 15, -10, 10, 0],
                rotate: [-2, 2, -2, 2, -1, 1, 0],
                transition: { duration: 0.6, ease: "easeInOut" }
            });

            // 3. 효과음 재생
            if (options.useSoundEffects) {
                popAudio.current.currentTime = 0;
                popAudio.current.play().catch(e => { });
                explosionAudio.current.currentTime = 0;
                explosionAudio.current.play().catch(e => { });
            }

            await new Promise(r => setTimeout(r, 100));

            const fixedMap = {};
            Object.keys(fixedSeats).forEach(sid => {
                if (fixedSeats[sid] && assignments[sid]) fixedMap[sid] = assignments[sid];
            });

            const dynamicRules = {
                avoidPairs: [...(rules.avoidPairs || [])],
                forcePairs: [...(rules.forcePairs || [])],
                noBackRow: [...(rules.noBackRow || [])],
                forceFrontRow: [...(rules.forceFrontRow || [])],
                forceFirstRow: [...(rules.forceFirstRow || [])]
            };

            students.forEach(s => {
                const detail = s.details || '';
                if (detail.includes('맨앞') || detail.includes('첫줄')) {
                    if (!dynamicRules.forceFirstRow.includes(s.name)) dynamicRules.forceFirstRow.push(s.name);
                } else if (detail.includes('앞') || detail.includes('시력') || detail.includes('안경')) {
                    if (!dynamicRules.forceFrontRow.includes(s.name)) dynamicRules.forceFrontRow.push(s.name);
                }
                if (detail.includes('뒤') || detail.includes('키큼')) {
                    if (!dynamicRules.noBackRow.includes(s.name)) dynamicRules.noBackRow.push(s.name);
                }
                const pairMatch = detail.match(/([가-힣a-zA-Z]{2,4})(?:와|과)\s*짝/);
                if (pairMatch && pairMatch[1]) {
                    const partnerName = pairMatch[1].trim();
                    const pairStr = [s.name, partnerName].sort().join(',');
                    if (!dynamicRules.forcePairs.some(p => p.includes(s.name) && p.includes(partnerName))) {
                        dynamicRules.forcePairs.push(pairStr);
                    }
                }
            });

            const result = solveArrangement(students, seats, fixedMap, dynamicRules, seatDesignations, lastAssignments, options);
            if (result) setAssignments(result);

            // 4. 울트라 폭죽 & 풍선 터짐 효과
            const scalar = 2;
            const balloon = confetti.shapeFromPath({ path: 'M13.88,0.75 C10.99,1.03 8.32,2.44 6.25,4.72 C4.18,7.00 2.91,10.03 2.65,13.25 C2.44,15.82 2.91,18.39 3.99,20.69 C5.07,22.99 6.72,24.93 8.74,26.24 C10.76,27.55 13.08,28.23 15.42,28.21 C17.76,28.19 20.04,27.47 22.01,26.11 C23.98,24.75 25.56,22.81 26.54,20.55 C27.52,18.29 27.87,15.82 27.56,13.31 C27.25,10.80 26.29,8.42 24.80,6.42 C23.31,4.42 21.36,2.88 19.14,1.96 C17.47,1.26 15.68,0.85 13.88,0.75 Z' });

            confetti({
                particleCount: 150,
                spread: 160,
                origin: { y: 0.6 },
                colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff'],
                ticks: 300,
                gravity: 1.2,
                scalar: 1.8,
                shapes: ['circle', 'square', balloon],
                zIndex: 200
            });

            // 초대형 연쇄 폭발
            const duration = 2 * 1000;
            const end = Date.now() + duration;

            (function frame() {
                confetti({
                    particleCount: 5,
                    angle: 60,
                    spread: 80,
                    origin: { x: 0, y: 0.8 },
                    colors: ['#3b82f6', '#8b5cf6', '#ec4899'],
                    scalar: 1.5,
                    shapes: [balloon]
                });
                confetti({
                    particleCount: 5,
                    angle: 120,
                    spread: 80,
                    origin: { x: 1, y: 0.8 },
                    colors: ['#f59e0b', '#34d399', '#f87171'],
                    scalar: 1.5,
                    shapes: [balloon]
                });

                if (Date.now() < end) {
                    requestAnimationFrame(frame);
                }
            }());

            // 중앙 대형 풍선 군단
            setTimeout(() => {
                confetti({
                    particleCount: 100,
                    startVelocity: 45,
                    spread: 360,
                    origin: { x: 0.5, y: 0.5 },
                    shapes: [balloon],
                    scalar: 3,
                    colors: ['#FFF', '#FFD700', '#FF4500'],
                });
            }, 300);

        } catch (err) {
            console.error(err);
            alert("배치 중 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    // --- New Features Implementation ---

    const handleSaveAsImage = async () => {
        if (!canvasRef.current) return;
        try {
            setActionLoading('image');
            const canvas = await html2canvas(canvasRef.current, {
                backgroundColor: '#ffffff',
                scale: 2,
                useCORS: true
            });
            const imageData = canvas.toDataURL('image/png');
            const fileName = `자리배치_${new Date().getTime()}.png`;

            // 1. Save to local 'save' folder via Vite middleware
            const response = await fetch('/api/save-image', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ imageData, fileName })
            });

            const result = await response.json();

            // 2. Also download for user convenience
            const link = document.createElement('a');
            link.download = fileName;
            link.href = imageData;
            link.click();

            if (result.status === 'success') {
                alert(`이미지가 'save' 폴더에 성공적으로 저장되었습니다!\n파일명: ${fileName}`);
            }
        } catch (e) {
            console.error("Image Save Error", e);
            alert("이미지 저장 중 오류가 발생했습니다.");
        } finally {
            setActionLoading(null);
        }
    };

    const handleSaveToSheet = async () => {
        try {
            setActionLoading('sheet');
            const success = await api.saveToSheet(assignments);
            if (success) {
                alert("구글 시트에 성공적으로 저장되었습니다!");
            } else {
                alert("시트 저장 중 오류가 발생했습니다.");
            }
        } catch (e) {
            console.error(e);
        } finally {
            setActionLoading(null);
        }
    };

    const handleOpenHistory = async () => {
        try {
            setActionLoading('load');
            const list = await api.listHistory();
            setHistoryList(list);
            setShowHistory(true);
        } catch (e) {
            console.error(e);
        } finally {
            setActionLoading(null);
        }
    };

    const handleLoadHistoryItem = async (sheetName) => {
        try {
            setLoading(true);
            const data = await api.loadHistory(sheetName);
            if (data) {
                // Map the data back to assignments
                const newAssignments = {};
                data.forEach(item => {
                    // Find actual student object from our master list to maintain consistency
                    const masterStudent = students.find(s => s.id === item.studentId || s.name === item.studentName);
                    if (masterStudent) {
                        newAssignments[item.seatId] = masterStudent;
                    }
                });
                setAssignments(newAssignments);
                setShowHistory(false);
                alert(`'${sheetName}' 데이터를 성공적으로 불러왔습니다!`);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const autoReflectedRules = useMemo(() => {
        const result = { first: [], front: [], back: [], pairs: [] };
        students.forEach(s => {
            const detail = s.details || '';
            if (detail.includes('맨앞') || detail.includes('첫줄')) result.first.push(s.name);
            else if (detail.includes('앞') || detail.includes('시력')) result.front.push(s.name);
            if (detail.includes('뒤') || detail.includes('키큼')) result.back.push(s.name);
            const pairMatch = detail.match(/([가-힣a-zA-Z]{2,4})(?:와|과)\s*짝/);
            if (pairMatch) result.pairs.push(`${s.name}♥${pairMatch[1].trim()}`);
        });
        return result;
    }, [students]);

    const stats = useMemo(() => ({
        total: students.length,
        male: students.filter(s => s.gender === '남').length,
        female: students.filter(s => s.gender === '여').length,
        fixed: Object.values(fixedSeats).filter(Boolean).length
    }), [students, fixedSeats]);

    const selectedSeat = seats.find(s => s.id === selectedSeatId);
    const selectedStudent = assignments[selectedSeatId];

    return (
        <div className="h-screen flex flex-col bg-gray-50 overflow-hidden font-sans select-none">
            <header className="h-14 bg-white border-b flex items-center justify-between px-6 shrink-0 shadow-sm z-30">
                <div className="flex items-center gap-2">
                    <Monitor className="text-primary w-5 h-5" />
                    <h1 className="font-bold text-lg bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                        ClassSeat Manager
                    </h1>
                </div>
                <div className="flex items-center gap-4 text-gray-500 text-sm">
                    <button
                        onClick={() => setShowHelp(true)}
                        className="flex items-center gap-1 hover:text-primary transition-colors font-bold"
                    >
                        <CircleHelp size={18} /> 사용방법
                    </button>
                </div>
            </header>

            <div className="flex flex-1 overflow-hidden">
                <aside className="w-72 bg-white border-r flex flex-col p-4 gap-6 shrink-0 shadow-inner z-20 overflow-y-auto">
                    <section>
                        <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2 tracking-widest">
                            <Sparkles size={14} className="text-indigo-500" /> 메인 메뉴
                        </h3>
                        <div className="space-y-2">
                            <button
                                onClick={handleShuffle}
                                disabled={loading}
                                className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-3 shadow-lg shadow-blue-100 transition-all active:scale-[0.98] disabled:opacity-50"
                            >
                                <Wand2 size={20} className={loading ? "animate-spin" : ""} /> {loading ? "배치 중..." : "새 자리 배치"}
                            </button>
                            <div className="grid grid-cols-2 gap-2">
                                <Link to="/layout" className="flex-1 py-2 bg-gray-50 hover:bg-gray-100 text-gray-700 border border-gray-200 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors">
                                    <LayoutGrid size={14} /> 레이아웃
                                </Link>
                                <button
                                    onClick={() => { if (confirm('초기화할까요?')) resetLayout(); }}
                                    className="flex-1 py-2 bg-gray-50 hover:bg-gray-100 text-gray-400 rounded-lg font-bold text-xs flex items-center justify-center gap-2 border border-transparent"
                                >
                                    <RotateCcw size={14} /> 초기화
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* --- Save & Load Section --- */}
                    <section className="bg-indigo-50/50 p-3 rounded-2xl border border-indigo-100/50">
                        <h3 className="text-xs font-bold text-indigo-400 uppercase mb-3 flex items-center gap-2 tracking-widest">
                            <Database size={14} /> 데이터 관리
                        </h3>
                        <div className="grid grid-cols-1 gap-2">
                            <button
                                onClick={handleSaveAsImage}
                                disabled={!!actionLoading}
                                className="w-full py-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-bold text-xs flex items-center justify-center gap-2 hover:bg-gray-50 transition-all shadow-sm active:scale-95"
                            >
                                {actionLoading === 'image' ? <Loader2 size={14} className="animate-spin" /> : <ImageIcon size={14} className="text-blue-500" />}
                                이미지로 저장
                            </button>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    onClick={handleSaveToSheet}
                                    disabled={!!actionLoading}
                                    className="py-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-bold text-xs flex items-center justify-center gap-2 hover:bg-gray-50 transition-all shadow-sm active:scale-95"
                                >
                                    {actionLoading === 'sheet' ? <Loader2 size={14} className="animate-spin" /> : <CloudUpload size={14} className="text-green-500" />}
                                    시트저장
                                </button>
                                <button
                                    onClick={handleOpenHistory}
                                    disabled={!!actionLoading}
                                    className="py-2 bg-white text-gray-700 border border-gray-200 rounded-lg font-bold text-xs flex items-center justify-center gap-2 hover:bg-gray-50 transition-all shadow-sm active:scale-95"
                                >
                                    {actionLoading === 'load' ? <Loader2 size={14} className="animate-spin" /> : <CloudDownload size={14} className="text-orange-500" />}
                                    불러오기
                                </button>
                            </div>
                        </div>
                    </section>

                    <section className="bg-gray-50/80 p-3 rounded-2xl border border-gray-100">
                        <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
                            <Layers size={14} className="text-orange-500" /> 구성 옵션
                        </h3>
                        <div className="space-y-3">
                            {[
                                { label: "덮개 효과", key: "isCoverEffect" },
                                { label: "이전 자리 안앉기", key: "avoidPrevSeat" },
                                { label: "이전 짝궁 안만나기", key: "avoidPrevPartner" },
                                { label: "남녀 자동 배치", key: "autoGenderMix" },
                                { label: "효과음 소리", key: "useSoundEffects" }
                            ].map(opt => (
                                <label key={opt.key} className="flex items-center justify-between cursor-pointer group">
                                    <span className="text-sm font-bold text-gray-600 group-hover:text-primary transition-colors">{opt.label}</span>
                                    <input type="checkbox" checked={options[opt.key]} onChange={(e) => setOptions({ [opt.key]: e.target.checked })} className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer" />
                                </label>
                            ))}
                        </div>
                    </section>

                    <section>
                        <h3 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-2">
                            <CircleHelp size={14} className="text-blue-500" /> 특이사항 (반영규칙)
                        </h3>
                        <div className="space-y-2 bg-blue-50/40 p-3 rounded-xl border border-blue-50 max-h-[160px] overflow-y-auto">
                            {autoReflectedRules.first.length > 0 && (
                                <div className="mb-2">
                                    <div className="text-[10px] font-black text-red-600 mb-1 flex items-center gap-1"><History size={10} /> !! 맨앞자리</div>
                                    <div className="flex flex-wrap gap-1">{autoReflectedRules.first.map(n => <span key={n} className="px-1.5 py-0.5 bg-white border border-red-100 text-red-600 rounded text-[10px] font-bold">{n}</span>)}</div>
                                </div>
                            )}
                            {autoReflectedRules.front.length > 0 && (
                                <div className="mb-2">
                                    <div className="text-[10px] font-black text-blue-500 mb-1 flex items-center gap-1"><RefreshCw size={10} /> ↑ 앞자리</div>
                                    <div className="flex flex-wrap gap-1">{autoReflectedRules.front.map(n => <span key={n} className="px-1.5 py-0.5 bg-white border border-blue-100 text-blue-600 rounded text-[10px] font-bold">{n}</span>)}</div>
                                </div>
                            )}
                            {autoReflectedRules.pairs.length > 0 && (
                                <div className="mb-2">
                                    <div className="text-[10px] font-black text-pink-500 mb-1 flex items-center gap-1"><Scissors size={10} /> ♥ 희망짝</div>
                                    <div className="flex flex-wrap gap-1">{autoReflectedRules.pairs.map(p => <span key={p} className="px-1.5 py-0.5 bg-white border border-pink-100 text-pink-600 rounded text-[10px] font-bold">{p}</span>)}</div>
                                </div>
                            )}
                        </div>
                    </section>

                    {selectedSeatId && (
                        <section className="mt-auto pt-4 border-t animate-in fade-in slide-in-from-bottom-5">
                            <div className="bg-gray-900 text-white rounded-[1.5rem] p-4 shadow-2xl">
                                <div className="text-[10px] font-black opacity-30 tracking-widest mb-1">{selectedSeatId}</div>
                                <div className="text-lg font-black mb-3">
                                    {selectedStudent ? <>{selectedStudent.name} <span className="text-xs opacity-50 font-medium">({selectedStudent.gender})</span></> : <span className="text-gray-500">빈 좌석</span>}
                                </div>
                                <div className="space-y-2">
                                    <button
                                        onClick={() => toggleFixedSeat(selectedSeatId)}
                                        className={cn("w-full py-2.5 rounded-xl flex items-center justify-center gap-2 font-black text-sm transition-all", fixedSeats[selectedSeatId] ? "bg-red-500 hover:bg-red-600 border-red-400" : "bg-white/10 hover:bg-white/20 text-white border border-white/10")}
                                    >
                                        <Lock size={16} /> {fixedSeats[selectedSeatId] ? '고정 해제' : '자리 고정'}
                                    </button>
                                    <div className="flex gap-2">
                                        <button onClick={() => toggleDesignation(selectedSeatId, '남')} className={cn("flex-1 text-[10px] py-2 rounded-lg font-bold border transition-all", seatDesignations[selectedSeatId] === '남' ? "bg-blue-600 border-blue-400" : "bg-white/5 border-transparent hover:bg-white/10")}>남학생용</button>
                                        <button onClick={() => toggleDesignation(selectedSeatId, '여')} className={cn("flex-1 text-[10px] py-2 rounded-lg font-bold border transition-all", seatDesignations[selectedSeatId] === '여' ? "bg-pink-600 border-pink-400" : "bg-white/5 border-transparent hover:bg-white/10")}>여학생용</button>
                                    </div>
                                </div>
                            </div>
                        </section>
                    )}
                </aside>

                <main className="flex-1 overflow-auto bg-[#f1f5f9] relative">
                    <div className="p-12 w-fit">
                        <motion.div
                            ref={canvasRef}
                            animate={mainControls}
                            className="relative w-[1600px] h-[1000px] bg-white rounded-[3rem] shadow-2xl border border-white p-12"
                        >
                            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-12 bg-gray-800 text-white rounded-b-2xl flex items-center justify-center font-bold tracking-widest text-sm shadow-xl z-20">
                                교 탁 (Teacher)
                            </div>

                            <div className="relative w-full h-full pt-12 grid-pattern">
                                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                    <SortableContext items={seats.map(s => s.id)} strategy={rectSortingStrategy}>
                                        {seats.map(seat => (
                                            <div key={seat.id} className="absolute transition-all duration-700" style={{ left: seat.x, top: seat.y, width: 105, height: 85 }}>
                                                <SeatCard
                                                    {...seat}
                                                    seatNumber={seat.num}
                                                    student={assignments[seat.id]}
                                                    isFixed={!!fixedSeats[seat.id]}
                                                    isSelected={selectedSeatId === seat.id}
                                                    designation={seatDesignations[seat.id]}
                                                    onToggleFix={toggleFixedSeat}
                                                    onClick={setSelectedSeatId}
                                                    isCovered={options.isCoverEffect && !uncoveredSeats[seat.id]}
                                                    onReveal={revealSeat}
                                                />
                                            </div>
                                        ))}
                                    </SortableContext>
                                </DndContext>
                            </div>
                        </motion.div>
                    </div>

                    {/* --- History Load Overlay --- */}
                    <AnimatePresence>
                        {showHistory && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 z-[100] bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-8"
                                onClick={() => setShowHistory(false)}
                            >
                                <motion.div
                                    initial={{ scale: 0.9, y: 20 }}
                                    animate={{ scale: 1, y: 0 }}
                                    className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
                                    onClick={e => e.stopPropagation()}
                                >
                                    <div className="p-6 bg-gradient-to-r from-indigo-600 to-blue-600 text-white flex justify-between items-center">
                                        <div>
                                            <h2 className="text-xl font-black text-white">지난 배치 불러오기</h2>
                                            <p className="text-xs opacity-70 font-medium tracking-tight">구글 시트에 저장된 과거 기록을 확인하세요.</p>
                                        </div>
                                        <button onClick={() => setShowHistory(false)} className="p-2 hover:bg-white/20 rounded-full transition-colors text-white">
                                            <X size={20} />
                                        </button>
                                    </div>
                                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                                        {historyList.length > 0 ? historyList.map(name => (
                                            <button
                                                key={name}
                                                onClick={() => handleLoadHistoryItem(name)}
                                                className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-indigo-50 border border-gray-100 hover:border-indigo-200 rounded-2xl transition-all group"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-white rounded-xl shadow-sm flex items-center justify-center text-indigo-500">
                                                        <CheckCircle2 size={24} />
                                                    </div>
                                                    <div className="text-left">
                                                        <div className="font-bold text-gray-800 text-sm group-hover:text-indigo-700">{name}</div>
                                                        <div className="text-[10px] text-gray-400 font-medium">Click to restore this arrangement</div>
                                                    </div>
                                                </div>
                                                <ChevronRight size={16} className="text-gray-300 group-hover:text-indigo-400 group-hover:translate-x-1 transition-all" />
                                            </button>
                                        )) : (
                                            <div className="h-40 flex flex-col items-center justify-center text-gray-400 italic text-sm">
                                                저장된 기록이 없습니다.
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* --- Help Modal Overlay --- */}
                    <AnimatePresence>
                        {showHelp && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="absolute inset-0 z-[150] bg-slate-900/60 backdrop-blur-xl flex items-center justify-center p-8"
                                onClick={() => setShowHelp(false)}
                            >
                                <motion.div
                                    initial={{ scale: 0.9, y: 30 }}
                                    animate={{ scale: 1, y: 0 }}
                                    className="bg-white w-full max-w-2xl rounded-[3rem] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.3)] overflow-hidden flex flex-col"
                                    onClick={e => e.stopPropagation()}
                                >
                                    <div className="p-8 bg-gradient-to-br from-blue-700 via-indigo-700 to-purple-800 text-white relative">
                                        <div className="absolute top-6 right-6">
                                            <button onClick={() => setShowHelp(false)} className="p-2 hover:bg-white/20 rounded-full transition-colors text-white">
                                                <X size={24} />
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-4 mb-2">
                                            <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center">
                                                <Sparkles className="text-yellow-300" size={28} />
                                            </div>
                                            <h2 className="text-3xl font-black text-white tracking-tighter">사용 가이드</h2>
                                        </div>
                                        <p className="text-blue-100 text-sm font-medium opacity-80">ClassSeat Manager Pro를 200% 활용하는 방법</p>
                                    </div>

                                    <div className="p-10 space-y-8 overflow-y-auto max-h-[60vh]">
                                        {[
                                            { step: "01", title: "학생 데이터 준비", desc: "구글 시트의 '학생명렬' 시트에 이름, 성별, 번호를 입력하세요. 특이사항 열에 '맨앞', '거울 근처' 등을 입력하면 AI가 분석합니다." },
                                            { step: "02", title: "배치 규칙 설정", desc: "사용자 시트의 'hidden' 탭에서 앙숙 관계나 단짝 관계를 설정하세요. 시스템이 자동으로 피하거나 붙여서 배치합니다." },
                                            { step: "03", title: "레이아웃 디자인", desc: "왼쪽 메뉴의 '레이아웃'을 눌러 우리 반 교실 형태에 맞게 책상을 배치하세요. 드래그로 위치 조절이 가능합니다." },
                                            { step: "04", title: "지능형 자리 배치", desc: "'새 자리 배치' 버튼을 누르면 3초 카운트다운 후 화려한 효과와 함께 최적의 배기 결과가 나타납니다." },
                                            { step: "05", title: "결과 저장 및 기록", desc: "완성된 자리는 '이미지로 저장'하거나 '시트 저장'을 눌러 구글 시트에 히스토리를 남길 수 있습니다." }
                                        ].map((item, idx) => (
                                            <div key={idx} className="flex gap-6 items-start group">
                                                <div className="text-4xl font-black text-indigo-100 group-hover:text-indigo-200 transition-colors shrink-0 leading-none">{item.step}</div>
                                                <div>
                                                    <h4 className="font-black text-gray-800 text-lg mb-1 group-hover:text-indigo-600 transition-colors">{item.title}</h4>
                                                    <p className="text-gray-500 text-sm leading-relaxed font-medium">{item.desc}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="p-8 bg-gray-50 border-t flex justify-center">
                                        <button
                                            onClick={() => setShowHelp(false)}
                                            className="px-8 py-3 bg-gray-900 text-white rounded-2xl font-black text-sm hover:bg-gray-800 transition-all active:scale-95 shadow-lg"
                                        >
                                            확인했습니다
                                        </button>
                                    </div>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* --- Countdown Overlay --- */}
                    <AnimatePresence>
                        {countdown && (
                            <motion.div
                                initial={{ opacity: 0, scale: 0.5 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 2 }}
                                className="absolute inset-0 z-[200] flex items-center justify-center pointer-events-none"
                            >
                                <motion.div
                                    key={countdown}
                                    initial={{ scale: 0.5, opacity: 0 }}
                                    animate={{ scale: [0.5, 1.2, 1], opacity: 1 }}
                                    className="text-[20rem] font-black text-primary drop-shadow-[0_20px_50px_rgba(59,130,246,0.5)]"
                                >
                                    {countdown}
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </main>
            </div>

            <footer className="h-10 bg-white border-t flex items-center px-6 text-[11px] text-gray-400 shrink-0 z-30 justify-between">
                <div className="flex items-center gap-5">
                    <span className="flex items-center gap-1 font-bold text-gray-500"><Users size={12} /> {stats.total}명</span>
                    <div className="flex gap-2">
                        <span className="text-blue-500 font-bold">남 {stats.male}</span>
                        <span className="text-pink-500 font-bold">여 {stats.female}</span>
                    </div>
                    <span className="flex items-center gap-1 text-red-500 font-bold"><Lock size={12} /> 고정 {stats.fixed}</span>
                </div>
                <div>ClassSeat Manager <span className="text-indigo-600 font-black">v3.0 ENTERPRISE</span></div>
            </footer>
        </div>
    );
}
