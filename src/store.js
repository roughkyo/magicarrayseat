import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useStore = create(
    persist(
        (set, get) => ({
            seats: [],
            setSeats: (seats) => set({ seats }),

            studentCount: 0,
            setStudentCount: (count) => set({ studentCount: count }),

            assignments: {},
            setAssignments: (assignments) => {
                // Before setting new, save current to lastAssignment for historical rules
                const current = get().assignments;
                if (Object.keys(current).length > 0) {
                    set({ lastAssignments: current });
                }
                set({ assignments });
            },

            lastAssignments: {}, // Store for "Avoid Previous Seat/Partner"

            fixedSeats: {},
            toggleFixedSeat: (seatId) => set((state) => ({
                fixedSeats: { ...state.fixedSeats, [seatId]: !state.fixedSeats[seatId] }
            })),

            seatDesignations: {},
            toggleDesignation: (seatId, type) => set((state) => ({
                seatDesignations: {
                    ...state.seatDesignations,
                    [seatId]: state.seatDesignations[seatId] === type ? null : type
                }
            })),

            // --- Options ---
            options: {
                isCoverEffect: false,
                avoidPrevSeat: false,
                avoidPrevPartner: false,
                autoGenderMix: false,
                useSoundEffects: false,
            },
            setOptions: (newOptions) => set((state) => ({
                options: { ...state.options, ...newOptions }
            })),

            // --- Cover Effect State ---
            uncoveredSeats: {}, // { [seatId]: true }
            revealSeat: (seatId) => set((state) => ({
                uncoveredSeats: { ...state.uncoveredSeats, [seatId]: true }
            })),
            resetUncovered: () => set({ uncoveredSeats: {} }),

            selectedSeatId: null,
            setSelectedSeatId: (id) => set({ selectedSeatId: id }),

            resetLayout: (count = 30) => {
                const newSeats = [];
                // Calculate optimal grid. Aim for ~6 columns as default.
                const COLS = count <= 20 ? 4 : (count <= 28 ? 6 : 8);
                const ROWS = Math.ceil(count / COLS);

                const CELL_W = 160;
                const CELL_H = 120;

                for (let i = 0; i < count; i++) {
                    const r = Math.floor(i / COLS);
                    const c = i % COLS;
                    const seatNum = i + 1;
                    newSeats.push({
                        id: `seat-${seatNum}`,
                        num: seatNum,
                        x: 50 + c * CELL_W,
                        y: 100 + r * CELL_H
                    });
                }
                set({
                    seats: newSeats,
                    assignments: {},
                    fixedSeats: {},
                    seatDesignations: {},
                    lastAssignments: {},
                    uncoveredSeats: {}
                });
            }
        }),
        { name: 'class-seat-storage-v4' } // Upgraded version for new features
    )
);
