'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import CodeMirror from '@uiw/react-codemirror';
import { yaml } from '@codemirror/lang-yaml';
import { githubDark } from '@uiw/codemirror-theme-github';

export default function HistoryPage() {
    const [history, setHistory] = useState([]);
    const [selectedItem, setSelectedItem] = useState(null);

    useEffect(() => {
        try {
            const saved = localStorage.getItem('mythic_history');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    setHistory(parsed.slice().reverse()); // Newest first
                }
            }
        } catch (e) {
            console.error("Failed to load history", e);
        }
    }, []);

    const handleDelete = (timestamp) => {
        if (!confirm("Xóa mục lịch sử này?")) return;
        const newHistory = history.filter(h => h.timestamp !== timestamp);
        setHistory(newHistory);
        // Save back in chronological order
        const chronological = newHistory.slice().reverse();
        localStorage.setItem('mythic_history', JSON.stringify(chronological));
    };

    const handleRestoreToGenerator = (item) => {
        try {
            localStorage.setItem('mythic_restore', JSON.stringify(item));
        } catch (e) {
            console.error("Failed to stage restore item", e);
        }
    };

    const formatDate = (ts) => new Date(ts).toLocaleString();

    return (
        <div className="container-fluid" style={{ padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1 style={{ fontSize: '2rem', fontWeight: 700, margin: 0 }}>Lịch Sử Tạo</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>Xem lại và quản lý các skill đã tạo.</p>
                </div>
                <Link href="/" className="btn-secondary">
                    ← Quay lại Trang Chủ
                </Link>
            </div>

            <div style={{ display: 'flex', gap: '2rem', height: 'calc(100vh - 150px)' }}>
                {/* List */}
                <div className="card" style={{ width: '300px', overflowY: 'auto', padding: '1rem' }}>
                    {history.length === 0 ? (
                        <p style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chưa có lịch sử nào.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {history.map(item => (
                                <div
                                    key={item.timestamp}
                                    onClick={() => setSelectedItem(item)}
                                    className={`card ${selectedItem?.timestamp === item.timestamp ? 'active-history-item' : ''}`}
                                    style={{
                                        padding: '1rem',
                                        cursor: 'pointer',
                                        border: selectedItem?.timestamp === item.timestamp ? '1px solid var(--primary-color)' : '1px solid var(--border-color)',
                                        background: selectedItem?.timestamp === item.timestamp ? 'rgba(56, 189, 248, 0.1)' : 'var(--bg-secondary)'
                                    }}
                                >
                                    <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                                        {item.inputs.skill_name || "Unnamed Skill"}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        {formatDate(item.timestamp)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Details */}
                <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    {selectedItem ? (
                        <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
                                <div>
                                    <h2 style={{ fontSize: '1.5rem', margin: 0 }}>{selectedItem.inputs.skill_name || "Unnamed"}</h2>
                                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Input: {selectedItem.inputs.mechanic_input || selectedItem.inputs.freeform}</span>
                                </div>
                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <button
                                        onClick={() => handleRestoreToGenerator(selectedItem)}
                                        className="btn-sm"
                                        style={{ background: 'var(--primary-color)', color: 'white' }}
                                    >
                                        Khôi phục ở Generator
                                    </button>
                                    <button
                                        onClick={() => handleDelete(selectedItem.timestamp)}
                                        className="btn-sm"
                                        style={{ background: 'var(--btn-destructive-bg)', color: 'white' }}
                                    >
                                        Xóa
                                    </button>
                                </div>
                            </div>

                            <div style={{ flex: 1, overflow: 'hidden' }}>
                                <CodeMirror
                                    value={selectedItem.outputs.skillYaml}
                                    height="100%"
                                    theme={githubDark}
                                    extensions={[yaml()]}
                                    readOnly={true}
                                />
                            </div>
                        </>
                    ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>
                            Chọn một mục để xem chi tiết
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
