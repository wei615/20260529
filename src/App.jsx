import { useState, useEffect, useMemo } from 'react'
import './App.css'

// 請在此替換為你部署後的 Google Apps Script 網址
const GAS_URL = 'YOUR_GAS_WEB_APP_URL';

const CATEGORY_PALETTE = ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51'];
const PAGE_COLORS = {
  bg: '#e9e3e6',
  header: '#9a8f97',
  text: '#736f72',
  border: '#b2b2b2',
  accent: '#c3baba'
};

const INITIAL_CATEGORIES = [
  { name: '工作', color: CATEGORY_PALETTE[0] },
  { name: '個人', color: CATEGORY_PALETTE[1] },
];

function App() {
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState(INITIAL_CATEGORIES);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // 表單狀態
  const [formData, setFormData] = useState({
    title: '',
    start: '',
    end: '',
    description: '',
    category: '工作',
    newCategoryName: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    if (GAS_URL.includes('https://script.google.com/macros/s/AKfycbwmyo9YryKLDs-9eSGUQ_7AwJ65a-n2beesGy9lDvi08qAoZvI8Wvj1cAzqnvl6XL8z/exec')) return;
    setLoading(true);
    try {
      const res = await fetch(GAS_URL);
      const data = await res.json();
      if (Array.isArray(data)) setEvents(data);
    } catch (e) {
      console.error("讀取失敗", e);
    } finally {
      setLoading(false);
    }
  };

  const saveData = async (updatedEvents) => {
    if (GAS_URL.includes('YOUR_GAS_WEB_APP_URL')) return;
    setLoading(true);
    try {
      await fetch(GAS_URL, {
        method: 'POST',
        body: JSON.stringify(updatedEvents),
      });
    } catch (e) {
      console.error('同步失敗', e);
    } finally {
      setLoading(false);
    }
  };

  // 日曆邏輯計算
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      days.push({ day: d, dateStr });
    }
    return days;
  }, [currentMonth]);

  const handleAddEvent = (e) => {
    e.preventDefault();
    let targetCategory = categories.find(c => c.name === formData.category);
    
    // 如果有輸入新分類名稱
    if (formData.newCategoryName.trim()) {
      const exists = categories.find(c => c.name === formData.newCategoryName);
      if (!exists) {
        targetCategory = { 
          name: formData.newCategoryName, 
          color: CATEGORY_PALETTE[categories.length % CATEGORY_PALETTE.length] 
        };
        setCategories([...categories, targetCategory]);
      } else {
        targetCategory = exists;
      }
    }

    const newEvent = {
      title: formData.title,
      start: formData.start,
      end: formData.end,
      description: formData.description,
      category: targetCategory.name,
      id: Date.now().toString(),
      color: targetCategory.color
    };

    const newEvents = [...events, newEvent];
    setEvents(newEvents);
    saveData(newEvents);
    setShowModal(false);
    setFormData({ title: '', start: '', end: '', description: '', category: '工作', newCategoryName: '' });
  };

  const deleteEvent = (id) => {
    if (window.confirm('確定要刪除此事項嗎？')) {
      const filtered = events.filter(ev => ev.id !== id);
      setEvents(filtered);
      saveData(filtered);
    }
  };

  const exportICS = () => {
    let ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MyCalendar//ZH'];
    events.forEach(event => {
      ics.push('BEGIN:VEVENT', `UID:${event.id}`, `SUMMARY:${event.title}`);
      ics.push(`DTSTART:${event.start.replace(/-/g, '')}T000000Z`);
      ics.push(`DTEND:${event.end.replace(/-/g, '')}T235959Z`);
      ics.push(`DESCRIPTION:${event.description}`, `CATEGORIES:${event.category}`, 'END:VEVENT');
    });
    ics.push('END:VCALENDAR');
    const blob = new Blob([ics.join('\r\n')], { type: 'text/calendar' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
    link.download = 'my-calendar.ics'; link.click();
  };

  const importICS = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      let text = event.target.result;
      
      // 1. 處理 ICS 的「摺疊行」(Unfolding): 移除換行後接著空格或定位點的情況
      text = text.replace(/\r?\n[ \t]/g, '');
      
      const vevents = text.split('BEGIN:VEVENT').slice(1);
      const imported = vevents.map(v => {
        // 2. 優化 Regex 以支援屬性參數 (例如 SUMMARY;CHARSET=UTF-8:)
        const titleMatch = v.match(/SUMMARY(?:;[^:]*)?:(.*)/);
        const title = titleMatch ? titleMatch[1].trim() : '無標題';
        
        const startMatch = v.match(/DTSTART(?:;[^:]*)?:(\d{8})/);
        const endMatch = v.match(/DTEND(?:;[^:]*)?:(\d{8})/);
        
        const startRaw = startMatch ? startMatch[1] : '';
        const endRaw = endMatch ? endMatch[1] : startRaw;
        
        const date = startRaw ? `${startRaw.slice(0,4)}-${startRaw.slice(4,6)}-${startRaw.slice(6,8)}` : '';
        const endDate = endRaw ? `${endRaw.slice(0,4)}-${endRaw.slice(4,6)}-${endRaw.slice(6,8)}` : date;
        
        const categoryMatch = v.match(/CATEGORIES(?:;[^:]*)?:(.*)/);
        const category = categoryMatch ? categoryMatch[1].trim().split(',')[0] : '工作';
        
        const descMatch = v.match(/DESCRIPTION(?:;[^:]*)?:(.*)/);
        const description = descMatch ? descMatch[1].trim().replace(/\\n/g, '\n').replace(/\\,/g, ',') : '匯入的事項';

        // 自動配對顏色
        const existingCat = categories.find(c => c.name === category);
        const color = existingCat ? existingCat.color : CATEGORY_PALETTE[0];

        return { id: Math.random().toString(36).substring(2, 11), title, start: date, end: endDate, description, category, color };
      }).filter(ev => ev.start); // 過濾掉無效日期
      
      if (imported.length > 0) {
        const newEvents = [...events, ...imported];
        setEvents(newEvents);
        saveData(newEvents);
        alert(`✨ 成功匯入 ${imported.length} 個事項！`);
      } else {
        alert('匯入失敗：找不到有效的行程資料，請確認檔案格式。');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // 清空 input 以便下次匯入同一檔案
  };

  return (
    <div className="full-calendar-container">
      {/* 背景裝飾圖案 */}
      <div className="bg-decor deco-1">☁️</div>
      <div className="bg-decor deco-2">⭐</div>
      <div className="bg-decor deco-3">✨</div>
      <div className="bg-decor deco-4">☁️</div>
      <div className="bg-decor deco-5">🌸</div>

      {/* 頂部導覽 */}
      <nav className="nav-bar">
        <div className="left-group">
          <button className="btn-add-main" onClick={() => setShowModal(true)}>+</button>
          <h2>{currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月</h2>
        </div>
        <div className="right-group">
          <button className="nav-btn" onClick={() => setCurrentMonth(new Date(new Date(currentMonth).setMonth(currentMonth.getMonth() - 1)))}>上個月</button>
          <button className="nav-btn" onClick={() => setCurrentMonth(new Date(new Date(currentMonth).setMonth(currentMonth.getMonth() + 1)))}>下個月</button>
          <button className="nav-btn" onClick={exportICS}>匯出</button>
          <label className="nav-btn btn-label">匯入<input type="file" hidden onChange={importICS} /></label>
          <button className="nav-btn sync-btn" onClick={fetchData} className={loading ? 'spinning nav-btn sync-btn' : 'nav-btn sync-btn'}>🔄</button>
        </div>
      </nav>

      {/* 日曆主網格 */}
      <div className="calendar-grid">
        {['日', '一', '二', '三', '四', '五', '六'].map(w => (
          <div key={w} className="weekday-header">{w}</div>
        ))}
        {calendarDays.map((day, index) => (
          <div key={index} className={`calendar-cell ${day ? '' : 'empty'}`}>
            {day && (
              <>
                <span className="day-number">{day.day}</span>
                <div className="cell-events">
                  {events.filter(ev => ev.start === day.dateStr).map(ev => (
                    <div 
                      key={ev.id} 
                      className="event-pill" 
                      style={{ backgroundColor: ev.color }}
                      title={ev.description}
                      onClick={() => deleteEvent(ev.id)}
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* 新增事項彈窗 */}
      {showModal && (
        <div className="modal-overlay">
          <form className="modal-content" onSubmit={handleAddEvent}>
            <h3>✨ 新增可愛事項</h3>
            <input type="text" placeholder="事項標題" required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
            <div className="row">
              <input type="date" required value={formData.start} onChange={e => setFormData({...formData, start: e.target.value})} />
              <input type="date" required value={formData.end} onChange={e => setFormData({...formData, end: e.target.value})} />
            </div>
            <div className="category-group">
              <select value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}>
                {categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
              <input type="text" placeholder="或建立新分類名稱" value={formData.newCategoryName} onChange={e => setFormData({...formData, newCategoryName: e.target.value})} />
            </div>
            <textarea placeholder="詳細描述" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
            <div className="modal-actions">
              <button type="button" className="modal-btn-cancel" onClick={() => setShowModal(false)}>取消</button>
              <button type="submit" className="modal-btn-confirm">儲存事項</button>
            </div>
          </form>
        </div>
      )}

      <style>{`
        .full-calendar-container { height: 100vh; display: flex; flex-direction: column; background: ${PAGE_COLORS.bg}; color: ${PAGE_COLORS.text}; font-family: 'Nunito', 'Quicksand', system-ui, sans-serif; position: relative; overflow: hidden; }
        
        /* 背景裝飾 */
        .bg-decor { position: absolute; font-size: 80px; opacity: 0.15; z-index: 0; pointer-events: none; filter: grayscale(30%); }
        .deco-1 { top: 10%; left: 5%; transform: rotate(-15deg); }
        .deco-2 { bottom: 15%; right: 10%; font-size: 120px; }
        .deco-3 { top: 40%; right: 5%; transform: rotate(20deg); }
        .deco-4 { bottom: 5%; left: 15%; }
        .deco-5 { top: 5%; right: 25%; font-size: 40px; }

        .nav-bar { display: flex; justify-content: space-between; align-items: center; padding: 15px 30px; background: ${PAGE_COLORS.header}; color: white; box-shadow: 0 4px 10px rgba(0,0,0,0.1); z-index: 10; }
        .left-group { display: flex; align-items: center; gap: 15px; }
        .btn-add-main { width: 45px; height: 45px; border-radius: 50%; border: none; background: white; color: ${PAGE_COLORS.header}; font-size: 28px; cursor: pointer; font-weight: bold; display: flex; align-items: center; justify-content: center; transition: transform 0.2s, box-shadow 0.2s; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
        .btn-add-main:hover { transform: scale(1.1); box-shadow: 0 6px 12px rgba(0,0,0,0.15); }
        
        /* 統一按鍵樣式 */
        .right-group { display: flex; gap: 8px; align-items: center; }
        .nav-btn { height: 38px; min-width: 85px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.3); background: rgba(255,255,255,0.2); color: white; cursor: pointer; font-size: 14px; font-weight: 500; display: flex; align-items: center; justify-content: center; transition: background 0.2s; }
        .nav-btn:hover { background: rgba(255,255,255,0.35); }
        .sync-btn { min-width: 40px; font-size: 18px; }
        .btn-label { padding: 0 15px; }

        .calendar-grid { flex: 1; display: grid; grid-template-columns: repeat(7, 1fr); grid-template-rows: auto repeat(5, 1fr); border-top: 1px solid ${PAGE_COLORS.border}; z-index: 5; background: rgba(255, 255, 255, 0.4); backdrop-filter: blur(2px); }
        .weekday-header { text-align: center; padding: 12px; background: ${PAGE_COLORS.accent}; border-right: 1px solid ${PAGE_COLORS.border}; font-weight: bold; font-size: 15px; }
        .calendar-cell { border-right: 1px solid ${PAGE_COLORS.border}; border-bottom: 1px solid ${PAGE_COLORS.border}; padding: 8px; background: rgba(255, 255, 255, 0.85); display: flex; flex-direction: column; min-height: 100px; transition: background 0.2s; }
        .calendar-cell:hover { background: #fff; }
        .calendar-cell.empty { background: rgba(245, 245, 245, 0.5); }
        .day-number { font-size: 12px; color: ${PAGE_COLORS.text}; font-weight: bold; margin-bottom: 4px; }
        
        .cell-events { display: flex; flex-direction: column; gap: 2px; }
        .event-pill { font-size: 11px; padding: 3px 8px; color: white; border-radius: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border: 1px solid rgba(255,255,255,0.2); }
        .event-pill:hover { transform: translateY(-1px); filter: brightness(1.1); }

        .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 100; }
        .modal-content { background: white; padding: 30px; border-radius: 20px; width: 420px; display: flex; flex-direction: column; gap: 18px; box-shadow: 0 10px 30px rgba(0,0,0,0.2); border: 4px solid ${PAGE_COLORS.accent}; }
        .modal-content h3 { margin: 0; color: ${PAGE_COLORS.header}; text-align: center; font-size: 22px; }
        .modal-content input, .modal-content select, .modal-content textarea { padding: 10px 15px; border: 2px solid ${PAGE_COLORS.bg}; border-radius: 12px; font-size: 14px; outline: none; transition: border-color 0.2s; }
        .modal-content input:focus { border-color: ${PAGE_COLORS.header}; }
        .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
        
        /* 彈窗按鍵統一 */
        .modal-actions { display: flex; gap: 12px; margin-top: 10px; }
        .modal-btn-cancel, .modal-btn-confirm { flex: 1; height: 45px; border-radius: 15px; border: none; cursor: pointer; font-size: 15px; font-weight: bold; transition: opacity 0.2s; }
        .modal-btn-cancel { background: ${PAGE_COLORS.bg}; color: ${PAGE_COLORS.text}; }
        .modal-btn-confirm { background: ${PAGE_COLORS.header}; color: white; }
        .modal-btn-cancel:hover, .modal-btn-confirm:hover { opacity: 0.85; }

        .spinning { animation: spin 1s linear infinite; }
        @keyframes spin { from {transform: rotate(0deg)} to {transform: rotate(360deg)} }

        @media (max-width: 600px) {
          .nav-bar { flex-direction: column; gap: 10px; padding: 10px; }
          .right-group { flex-wrap: wrap; justify-content: center; }
          .nav-btn { min-width: 70px; height: 34px; font-size: 12px; }
        }
      `}</style>
    </div>
  )
}

export default App
