import { useStore } from '../store.tsx';
import { useMediaFacts } from '../kit.tsx';
import { Visits } from './Visits.tsx';

export function Overview({ go, counts }: { go: (s: any) => void; counts: { inbox: number } }) {
  const { doc, dirty } = useStore();
  const { rows } = useMediaFacts();
  const published = doc.stories.filter((s) => s.status === 'published');
  const needEn = doc.stories.filter((s) => s.enStatus === 'needs_review').length + doc.photos.filter((p) => p.enStatus === 'needs_review').length;
  const review = doc.photos.filter((p) => p.review.needed && p.status === 'published').length;
  const missing = Object.values(rows).filter((r) => r.original_status === 'missing').length;
  return (
    <>
      <h1>أهلًا رواء</h1>
      <p className="lead">كل تعديل يُحفظ أولًا في المسودة. اضغطي «معاينة» لتري الموقع كما سيظهر، ثم «نشر» ليظهر للجميع.</p>
      {dirty && <div className="notice warn">لديك تغييرات غير محفوظة. اضغطي «حفظ المسودة» في الأعلى.</div>}
      <div className="stats">
        <div className="stat"><b>{published.length}</b><span>حكاية منشورة</span></div>
        <div className="stat"><b>{doc.photos.filter((p) => p.status === 'published').length}</b><span>صورة معروضة</span></div>
        <div className={'stat' + (counts.inbox ? ' warn' : '')}><b>{counts.inbox}</b><span>بانتظار مراجعتك في الوارد</span></div>
        <div className={'stat' + (needEn ? ' warn' : '')}><b>{needEn}</b><span>نص إنجليزي يحتاج مراجعة</span></div>
        <div className="stat"><b>{review}</b><span>صورة هويتها غير مؤكدة</span></div>
        <div className={'stat' + (missing ? ' warn' : '')}><b>{missing}</b><span>صورة أصلية بانتظار الرفع</span></div>
      </div>
      <Visits />
      <div className="card">
        <h2>اختصارات</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="b" onClick={() => go('stories')}>تعديل حكاية</button>
          <button className="b" onClick={() => go('photos')}>رفع صورة جديدة</button>
          <button className="b" onClick={() => go('gallery')}>ترتيب المعرض</button>
          <button className="b" onClick={() => go('home')}>صورة الواجهة والألبومات</button>
          <button className="b" onClick={() => go('theme')}>المظهر والألوان</button>
          <button className="b" onClick={() => go('inbox')}>المشاركات والرسائل</button>
        </div>
      </div>
      {missing > 0 && (
        <div className="card">
          <h2>الصور الأصلية الناقصة</h2>
          <p>{missing} صورة تُعرض بنسخة العرض المعتمدة، لكن ملفها الأصلي بالجودة الكاملة لم يصل بعد (الملف المرفوع انقطع). الصور سليمة على الموقع؛ الأصل محفوظ للأرشفة فقط. تُستكمل بأداة الاستيراد حين يصل الملف.</p>
        </div>
      )}
    </>
  );
}
