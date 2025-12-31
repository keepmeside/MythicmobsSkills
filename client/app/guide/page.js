"use client";
import React from 'react';
import Link from 'next/link';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

export default function GuidePage() {
    return (
        <div className="layout-container" style={{ overflowY: 'auto' }}>
            <header className="header-glass">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div className="logo-container">
                        <span className="logo-icon">🔮</span>
                    </div>
                    <div>
                        <h1 className="logo-text">Hướng Dẫn Sử Dụng</h1>
                        <p className="logo-subtext">MythicMobs AI Generator - Powered by Salyyy</p>
                    </div>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <Link href="/" className="btn-secondary">
                        ← Quay lại Generator
                    </Link>
                </div>
            </header>

            <main style={{ maxWidth: '900px', margin: '0 auto', padding: '2rem', paddingBottom: '100px' }}>

                {/* Section 1: Philosophy */}
                <section className="card mb-8">
                    <h2 className="text-gradient text-2xl mb-4">🧠 Phương pháp DẠY AI (Salyyy Protocol)</h2>
                    <div className="p-4 bg-dark-800 rounded-lg border border-white/10">
                        <p className="mb-4 text-gray-300">
                            Hệ thống này không phải là chatbot thông thường. Nó là một <b>AI Compiler</b>.
                            Để dạy nó hiệu quả, bạn cần tuân thủ quy tắc <b>Learning Loop</b> chuẩn:
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                            <div className="bg-red-900/20 border border-red-500/30 p-4 rounded">
                                <h3 className="text-red-400 font-bold mb-2">❌ Đừng làm thế này:</h3>
                                <ul className="list-disc pl-5 text-sm text-gray-400 space-y-1">
                                    <li>&quot;Ê sửa lại skill này đi&quot; (Chung chung)</li>
                                    <li>&quot;Code ngu quá&quot; (Không có giá trị học)</li>
                                    <li>Nhét toàn bộ wiki vào prompt</li>
                                </ul>
                            </div>
                            <div className="bg-emerald-900/20 border border-emerald-500/30 p-4 rounded">
                                <h3 className="text-emerald-400 font-bold mb-2">✅ Hãy làm thế này:</h3>
                                <ul className="list-disc pl-5 text-sm text-gray-400 space-y-1">
                                    <li>Chỉ rõ lỗi sai cụ thể (Luật + Mẫu).</li>
                                    <li><b>Rule:</b> &quot;Damage luôn phải có targeter.&quot;</li>
                                    <li><b>Pattern:</b> &quot;Dùng ArmorStand Marker cho AoE.&quot;</li>
                                </ul>
                            </div>
                        </div>

                        <h3 className="text-lg font-bold text-white mb-2">Quy trình chuẩn (Pipeline mới):</h3>
                        <ol className="list-decimal pl-5 space-y-2 text-gray-300">
                            <li><b>Generate:</b> Tạo YAML ban đầu (có thể chạy async qua Queue).</li>
                            <li><b>Evaluate:</b> Hệ thống tự kiểm tra lỗi (MM5 Rules + MCP Evaluator).</li>
                            <li><b>Auto-Fix:</b> Hệ thống tự sửa các lỗi cơ bản, hiển thị Diff trong tab <b>Diff (Fixes)</b>.</li>
                            <li><b>Diagnostics:</b> Tab Diagnostics cho bạn xem chi tiết cảnh báo, rule ID, v.v.</li>
                            <li><b>Assumptions:</b> Panel Assumptions cho phép bạn khóa các giả định (range, damage, v.v.) và reuse cho lần generate tiếp theo.</li>
                            <li><b>Review (Quan trọng):</b> Bạn bấm nút <b>Refine (Dạy AI)</b> trong Output.
                                <br /><span className="text-xs text-gray-500">Nếu thấy xịn: Đánh giá cao (4–5) → AI lưu làm mẫu (Example).</span>
                                <br /><span className="text-xs text-gray-500">Nếu thấy lỗi: Đánh giá 1–3 + Ghi chú lỗi rõ ràng → AI lưu làm bài học (Mistake).</span>
                            </li>
                        </ol>
                    </div>
                </section>

                {/* Section 2: Separation */}
                <section className="card mb-8">
                    <h2 className="text-gradient text-xl mb-4">📂 Cấu trúc File (Skills & Mobs)</h2>
                    <p className="text-gray-300 mb-4">
                        Hệ thống tự động tách biệt Skill và Mob để đảm bảo clean code.
                    </p>

                    <div className="flex gap-4">
                        <div className="flex-1">
                            <h4 className="font-mono text-blue-400 mb-2">Skills/*.yml</h4>
                            <div className="bg-black/50 p-3 rounded text-sm text-gray-400 font-mono">
                                FireStorm:<br />
                                &nbsp;&nbsp;Skills:<br />
                                &nbsp;&nbsp;&nbsp;&nbsp;- summon{"{type=FireStormMarker}"}<br />
                                <span className="text-green-500"># Chỉ gọi tên mob, không định nghĩa!</span>
                            </div>
                        </div>
                        <div className="flex-1">
                            <h4 className="font-mono text-purple-400 mb-2">Mobs/*.yml</h4>
                            <div className="bg-black/50 p-3 rounded text-sm text-gray-400 font-mono">
                                FireStormMarker:<br />
                                &nbsp;&nbsp;Type: ARMOR_STAND<br />
                                &nbsp;&nbsp;Options:<br />
                                &nbsp;&nbsp;&nbsp;&nbsp;Marker: true<br />
                                <span className="text-green-500"># Định nghĩa chi tiết ở đây</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Section 3: Branding */}
                <section className="card">
                    <h2 className="text-gradient text-xl mb-4">🏷️ Branding & Export</h2>
                    <p className="text-gray-300 mb-4">
                        Mọi file xuất ra đều được gắn thẻ bản quyền AI, giúp bạn dễ quản lý nguồn gốc.
                    </p>
                    <SyntaxHighlighter language="yaml" style={vscDarkPlus} customStyle={{ background: 'rgba(0,0,0,0.3)', borderRadius: '8px' }}>
                        {`#SKILL TẠO BỞI: MYTHICMOBS GENERATOR AI (FORMAT LẠI NNGHE HAY HƠN)
#AUTHOR AI: SALYYY

#NẾU SKILL CỦA BẠN CÓ ĐI KÈM VỚI MOBS THÌ HÃY ĐỀ CẬP ĐỂ NGƯỜI DÙNG BIẾT QUA TAB MOB YAML ĐỂ XEM

FireStorm:
  ...
`}
                    </SyntaxHighlighter>
                </section>

            </main>
        </div>
    );
}
