import { useEffect, useMemo, useState } from 'react';
import type { Period, PublicPhoto, PublicDoc, Story } from '../lib/types.ts';
import { PERIODS, periodPath, storyPath, tr as trl, excerpt, linkedInPost, localePath } from '../lib/content.ts';
import { useSite, useT } from './state.tsx';
import { Link, Plate, Img, Icon } from './ui.tsx';
import { Carousel, type CarouselItem } from './Carousel.tsx';
import { Coverflow, type FlowItem } from './Coverflow.tsx';
import { Lightbox, type LightGroup } from './Lightbox.tsx';
import { CommentForm, Comments, CommunityList, ContactForm, ShareForm } from './Forms.tsx';
import { navigate } from '../lib/router.ts';

type PubStory = PublicDoc['stories'][number];
const ORD: Record<Period, { ar: string; en: string }> = { before: { ar: 'الفصل الأول', en: 'Chapter one' }, war: { ar: 'الفصل الثاني', en: 'Chapter two' }, growing: { ar: 'الفصل الثالث', en: 'Chapter three' } };

function usePhotos() {
  const { doc } = useSite();
  return useMemo(() => new Map(doc.photos.map((p) => [p.id, p])), [doc]);
}
function periodStories(doc: PublicDoc, p: Period) {
  return doc.stories.filter((s) => s.period === p).sort((a, b) => a.order - b.order);
}
function storyPhotoList(story: PubStory, photos: Map<string, PublicPhoto>) {
  return story.stages.flatMap((s) => s.photoIds).map((id) => photos.get(id)).filter((p): p is PublicPhoto => !!p);
}

/* ── الرئيسية ─────────────────────────────── */
export function Home() {
  const { doc } = useSite();
  const { t, tr, href, lang } = useT();
  const photos = usePhotos();
  const hero = photos.get(doc.home.hero.photoId || '');
  const stories = new Map(doc.stories.map((s) => [s.id, s]));

  const album = (p: Period) => {
    const info = doc.periods[p];
    const items: CarouselItem[] = info.album.map((s) => {
      const photo = photos.get(s.photoId)!; const st = stories.get(s.storyId);
      return { key: s.id, photo, plant: st ? tr(st.plant) : tr(info.title), title: tr(s.title) || tr(photo.title), href: href(st ? storyPath(st.id) + `?photo=${photo.id}` : '/gallery') };
    }).filter((x) => x.photo);
    return (
      <section className={`album tint-${p}`} key={'album-' + p} aria-labelledby={`h-${p}`}>
        <div className="wrap album-head">
          <div className="titles">
            <span className="ord">{ORD[p][lang]}</span>
            <h2 id={`h-${p}`}>{tr(info.title)}</h2>
            <p>{tr(info.tagline)}</p>
          </div>
          <Link className="more" href={href(periodPath(p))}>{t('allStories')}</Link>
        </div>
        {items.length ? <Carousel items={items} label={tr(info.title)} /> : (
          <div className="album-empty"><Icon.sprout /><span>{t('albumEmpty')}</span></div>
        )}
      </section>
    );
  };

  const sections: Record<string, () => React.ReactElement | null> = {
    periods: () => (
      <section className="chapters" key="periods" aria-label={t('chapter')}>
        <div className="wrap stem-row">
          {PERIODS.map((p) => {
            const info = doc.periods[p];
            const thumbs = info.album.slice(0, 3).map((s) => photos.get(s.photoId)).filter(Boolean) as PublicPhoto[];
            const count = periodStories(doc, p).length;
            return (
              <Link key={p} href={href(periodPath(p))} className={`chapter-card ${p}`}>
                <span className="node"><Icon.leaf /></span>
                <span className="ord">{ORD[p][lang]}</span>
                <h3>{tr(info.title)}</h3>
                <p>{tr(info.tagline)}</p>
                <div className="thumbs">
                  {thumbs.map((ph) => <Img key={ph.id} photo={ph} sizes="80px" />)}
                  {!thumbs.length && <span className="count">{t('albumEmpty')}</span>}
                </div>
                {count > 0 && <div className="go">{lang === 'ar' ? `${count} ${count > 2 && count < 11 ? 'حكايات' : 'حكاية'}` : `${count} ${count === 1 ? 'story' : 'stories'}`}</div>}
              </Link>
            );
          })}
        </div>
      </section>
    ),
    'album-before': () => album('before'),
    'album-war': () => album('war'),
    'album-growing': () => album('growing'),
    quote: () => (
      <section className="quote" key="quote">
        <blockquote><p>{tr(doc.home.quote.body)}</p><footer>{tr(doc.home.quote.caption)}</footer></blockquote>
      </section>
    ),
    moments: () => {
      const m = doc.home.moments; const ph = photos.get(m.photoId || '');
      return (
        <section className="moments" key="moments">
          <div className="wrap">
            <div>
              <span className="k">{tr(m.eyebrow)}</span>
              <h2>{tr(m.title)}</h2>
              <p className="prose">{tr(m.body)}</p>
              {stories.get(m.storyId) && <Link className="btn ghost" href={href(storyPath(m.storyId))}>{tr(m.cta)}</Link>}
            </div>
            {ph && <Plate photo={ph} sizes="(max-width: 820px) 80vw, 420px" tape caption={false} />}
          </div>
        </section>
      );
    },
    invite: () => (
      <section className="invite wrap" key="invite">
        <div className="inner">
          <div><h2>{tr(doc.home.invite.title)}</h2><p>{tr(doc.home.invite.body)}</p></div>
          <Link className="btn" href={href('/community#share')}>{tr(doc.home.invite.cta)}</Link>
        </div>
      </section>
    ),
  };

  return (
    <>
      <section className="hero">
        <div className="wrap">
          {hero && <Plate photo={hero} sizes="(max-width: 820px) 92vw, 460px" eager tape caption={false} />}
          <div className="text">
            <div className="kicker">{tr(doc.home.hero.eyebrow)}</div>
            <h1>{tr(doc.home.hero.title)}</h1>
            <p className="lede">{tr(doc.home.hero.body)}</p>
            {hero && tr(doc.home.hero.caption) && <p style={{ color: 'var(--text-soft)', fontSize: 'var(--step--1)' }}>{tr(doc.home.hero.caption)}</p>}
            <div className="actions">
              <Link className="btn" href={href(doc.home.hero.ctaHref || '/chapter/before')}>{tr(doc.home.hero.cta)}</Link>
              <Link className="btn ghost" href={href('/gallery')}>{tr(doc.navigation.find((n) => n.id === 'gallery')?.label) || tr(doc.pages.gallery.title)}</Link>
            </div>
            <div className="author">{tr(doc.brand.author)}</div>
          </div>
        </div>
      </section>
      {doc.home.sections.filter((s) => s.visible).map((s) => sections[s.id]?.())}
    </>
  );
}

/* ── قائمة الحكايات بتكوينات متنوعة ─────────── */
function StoryRows({ stories }: { stories: PubStory[] }) {
  const { t, tr, href } = useT();
  const photos = usePhotos();
  if (!stories.length) return <div className="wrap"><div className="album-empty" style={{ marginInline: 0 }}><Icon.sprout /><span>{t('storiesEmpty')}</span></div></div>;
  return (
    <div className="wrap story-list">
      {stories.map((s) => {
        const list = storyPhotoList(s, photos);
        const cover = photos.get(s.cover || '') || list[0];
        const pics = cover ? [cover, ...list.filter((p) => p.id !== cover.id)].slice(0, 2) : [];
        return (
          <Link key={s.id} href={href(storyPath(s.id))} className="story-row">
            <div className="pics">
              {pics.length ? pics.map((p) => <div className="frame" key={p.id}><Img photo={p} sizes="(max-width: 760px) 60vw, 300px" /></div>) : <div className="typo">{tr(s.plant)}</div>}
            </div>
            <div>
              <span className="plant">{tr(s.plant)}</span>
              <h2>{tr(s.title)}</h2>
              <div className="sub">{tr(s.subtitle)}</div>
              <p>{excerpt(tr(s.intro), 200)}</p>
              <span className="go">{t('readStory')}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export function PeriodPage({ period }: { period: Period }) {
  const { doc } = useSite();
  const { tr, lang } = useT();
  const info = doc.periods[period];
  const stories = periodStories(doc, period);
  return (
    <div className={`period-${period}`}>
      <header className="page-head"><div className="wrap">
        <span className="ord">{ORD[period][lang]}</span>
        <h1>{tr(info.title)}</h1>
        <div className="tagline">{tr(info.tagline)}</div>
        {tr(info.lede) && <p className="lede">{tr(info.lede)}</p>}
        {tr(info.body) && <div className="prose" style={{ marginTop: 18 }}><p>{tr(info.body)}</p></div>}
      </div></header>
      <StoryRows stories={stories} />
    </div>
  );
}

/* ── صفحة الحكاية ─────────────────────────── */
export function StoryPage({ id }: { id: string }) {
  const { doc } = useSite();
  const { t, tr, href, lang } = useT();
  const photos = usePhotos();
  const story = doc.stories.find((s) => s.id === id);
  const [open, setOpen] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [toast, setToast] = useState('');

  const stages = story ? story.stages.map((st) => ({ ...st, photos: st.photoIds.map((pid) => photos.get(pid)).filter((p): p is PublicPhoto => !!p) })).filter((st) => tr(st.title) || tr(st.body) || st.photos.length) : [];
  const groups: LightGroup[] = stages.filter((s) => s.photos.length).map((s) => ({ label: tr(s.title), photos: s.photos }));

  useEffect(() => {
    const pid = new URLSearchParams(location.search).get('photo');
    if (pid && story && groups.some((g) => g.photos.some((p) => p.id === pid))) {
      requestAnimationFrame(() => document.querySelector(`[data-photo="${CSS.escape(pid)}"]`)?.scrollIntoView({ block: 'center' }));
    }
  }, [id]);
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('.stage')];
    if (!els.length) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number(e.target.getAttribute('data-i')));
    }, { rootMargin: '-35% 0px -55% 0px' });
    els.forEach((e) => io.observe(e)); return () => io.disconnect();
  }, [id, stages.length]);
  useEffect(() => { if (!toast) return; const tm = setTimeout(() => setToast(''), 3200); return () => clearTimeout(tm); }, [toast]);

  if (!story) return <NotFound />;
  const cover = photos.get(story.cover || '');
  const url = location.origin + localePath(storyPath(story.id), lang);
  const period = story.period !== 'none' ? story.period : null;
  const others = period ? periodStories(doc, period).filter((s) => s.id !== story.id).slice(0, 2) : [];

  const copyPost = async () => {
    const text = linkedInPost(doc, story, lang, url);
    try { await navigator.clipboard.writeText(text); setToast(t('copied')); }
    catch { window.prompt(t('copyFailed'), text); }
  };

  return (
    <article className={period ? `period-${period}` : ''}>
      <div className="wrap story-head">
        <div>
          <div className="crumbs">
            {period && <Link href={href(periodPath(period))}>{tr(doc.periods[period].title)}</Link>}
            <span aria-hidden="true">/</span>
            <span>{tr(story.plant)}</span>
          </div>
          <h1>{tr(story.title)}</h1>
          <div className="sub">{tr(story.subtitle)}</div>
          {story.author && <p style={{ marginTop: 12, color: 'var(--text-soft)' }}>{t('sharedBy', { name: story.author })}</p>}
        </div>
        {cover && <Plate photo={cover} sizes="(max-width: 820px) 76vw, 400px" eager tape onOpen={() => setOpen(cover.id)} caption={false} />}
      </div>
      <div className="wrap">
        <p className="story-intro">{tr(story.intro)}</p>
        {story.publicNote && tr(story.publicNote) && <p className="public-note">{tr(story.publicNote)}</p>}
      </div>

      {stages.length > 0 && (
        <div className="wrap growth">
          {stages.length > 1 ? (
            <nav className="growth-nav" aria-label={t('stagesLabel')}>
              <h2>{t('stagesLabel')}</h2>
              <ol>
                <span className="fill" style={{ height: `calc(${(active / Math.max(1, stages.length - 1)) * 100}% - 16px)` }} />
                {stages.map((st, i) => (
                  <li key={st.id} className={i === active ? 'on' : i < active ? 'done' : ''}>
                    <a href={`#stage-${st.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`stage-${st.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
                      <span className="n">{i + 1}</span>{tr(st.title) || t('stage') + ' ' + (i + 1)}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          ) : <div />}
          <div>
            {stages.map((st, i) => (
              <section key={st.id} id={`stage-${st.id}`} className="stage" data-i={i}>
                {(tr(st.title) || stages.length > 1) && (
                  <div className="stage-head">{stages.length > 1 && <span className="n">{i + 1}</span>}<h2>{tr(st.title)}</h2></div>
                )}
                {tr(st.body) && <p className="body">{tr(st.body)}</p>}
                {st.note && tr(st.note) && <p className="note">{tr(st.note)}</p>}
                {st.photos.length > 0 && (
                  <div className={`spread ${st.photos.length === 1 ? 'one' : st.photos.length === 2 ? 'two' : 'many'}`}>
                    {st.photos.map((p, k) => (
                      <div key={p.id} data-photo={p.id} style={{ display: 'contents' }}>
                        <Plate photo={p} sizes={st.photos.length === 1 ? '(max-width: 860px) 92vw, 560px' : '(max-width: 860px) 60vw, 340px'} onOpen={() => setOpen(p.id)} index={k + 1} tape={k === 0 && st.photos.length === 1} />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
      )}

      <div className="wrap">
        <div className="story-tools">
          <span className="label">{tr(story.plant)}</span>
          <a className="btn ghost" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener"><Icon.linkedin />{t('shareLinkedIn')}</a>
          <button className="btn ghost" type="button" onClick={copyPost}><Icon.copy />{t('copyLinkedIn')}</button>
        </div>
        {story.commentsEnabled ? <section className="comments" aria-labelledby="ch"><h2 id="ch">{t('commentsTitle')}</h2><Comments storyId={story.id} /><CommentForm storyId={story.id} /></section>
          : <p className="comments">{t('commentsClosed')}</p>}
      </div>
      {others.length > 0 && <section className="next-stories"><div className="wrap"><h2>{t('moreStories')}</h2></div><StoryRows stories={others} /></section>}
      {open && <Lightbox groups={groups.length ? groups : cover ? [{ label: '', photos: [cover] }] : []} startId={open} onClose={() => setOpen(null)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </article>
  );
}

/* ── المعرض: تركيز في المنتصف ─────────────── */
type Filter = 'all' | Period | 'unknown';
export function Gallery() {
  const { doc } = useSite();
  const { t, tr, href, lang } = useT();
  const photos = usePhotos();
  const stories = new Map(doc.stories.map((s) => [s.id, s]));
  const [filter, setFilter] = useState<Filter>(() => (new URLSearchParams(location.search).get('f') as Filter) || 'all');
  const [lightbox, setLightbox] = useState<{ list: PublicPhoto[]; id: string } | null>(null);
  const ordered = doc.gallery.order.map((id) => photos.get(id)).filter((p): p is PublicPhoto => !!p);
  const counts: Record<Filter, number> = { all: ordered.length, before: 0, war: 0, growing: 0, unknown: 0 };
  ordered.forEach((p) => { counts[p.period as Filter]++; });
  const list = filter === 'all' ? ordered : ordered.filter((p) => p.period === filter);
  const startId = new URLSearchParams(location.search).get('photo');
  const start = Math.max(0, list.findIndex((p) => p.id === startId));

  const items: FlowItem[] = list.map((p) => {
    const st = p.storyId ? stories.get(p.storyId) : undefined;
    const linkable = st && st.status === 'published';
    return {
      photo: p,
      plant: st ? tr(st.plant) : p.pending ? t('undetermined') : t('noStoryYet'),
      storyTitle: linkable ? tr(st!.title) : '',
      openLabel: linkable ? t('openStory') : t('zoom'),
      onOpen: linkable ? () => navigate(href(storyPath(st!.id)) + `?photo=${p.id}`) : () => setLightbox({ list, id: p.id }),
    };
  });
  const filters: Filter[] = ['all', 'before', 'war', 'growing', 'unknown'];
  const name = (f: Filter) => f === 'all' ? t('galleryAll') : f === 'unknown' ? t('galleryUnknown') : tr(doc.periods[f].title);
  const pick = (f: Filter) => { setFilter(f); const u = new URL(location.href); if (f === 'all') u.searchParams.delete('f'); else u.searchParams.set('f', f); u.searchParams.delete('photo'); history.replaceState(null, '', u); };

  return (
    <>
      <header className="page-head compact"><div className="wrap">
        <h1>{tr(doc.pages.gallery.title)}</h1>
        {tr(doc.pages.gallery.lede) && <p className="lede">{tr(doc.pages.gallery.lede)}</p>}
      </div></header>
      <div className="wrap">
        <div className="filters" role="group" aria-label={lang === 'ar' ? 'تصفية الصور' : 'Filter photos'}>
          {filters.filter((f) => f === 'all' || counts[f] > 0).map((f) => (
            <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => pick(f)}>{name(f)}<span className="c">{counts[f]}</span></button>
          ))}
        </div>
      </div>
      <div className="wrap">
        {items.length ? <Coverflow key={filter} items={items} start={start} label={tr(doc.pages.gallery.title)}
          onChange={(i) => { const u = new URL(location.href); u.searchParams.set('photo', list[i].id); history.replaceState(null, '', u); }} />
          : <div className="album-empty" style={{ marginInline: 0 }}><Icon.sprout /><span>{t('albumEmpty')}</span></div>}
      </div>
      {lightbox && <Lightbox groups={[{ label: '', photos: lightbox.list }]} startId={lightbox.id} onClose={() => setLightbox(null)} />}
    </>
  );
}

/* ── التعريف والتواصل والمجتمع والصفحات القانونية ── */
export function About() {
  const { doc } = useSite();
  const { tr } = useT();
  const pg = doc.pages.about; const photo = usePhotos().get(pg.photoId || '');
  return (
    <>
      <header className="page-head"><div className="wrap"><h1>{tr(pg.title)}</h1></div></header>
      <div className="wrap about-grid">
        <div>
          <div className="name">{tr(doc.brand.author)}</div>
          <div className="prose"><p>{tr(pg.body)}</p></div>
        </div>
        {photo && (
          <aside>
            <Plate photo={photo} sizes="(max-width: 820px) 90vw, 400px" tape caption={false} />
            {tr(pg.caption) && <p className="not-mine">{tr(pg.caption)}</p>}
          </aside>
        )}
      </div>
    </>
  );
}

export function Community() {
  const { doc } = useSite();
  const { t, tr } = useT();
  const pg = doc.pages.community;
  return (
    <>
      <header className="page-head"><div className="wrap"><h1>{tr(pg.title)}</h1>{tr(pg.lede) && <p className="lede">{tr(pg.lede)}</p>}</div></header>
      <div className="wrap cols">
        <section id="share" aria-labelledby="share-h">
          <h2 id="share-h" style={{ fontSize: 'var(--step-2)', marginBottom: 10 }}>{t('shareCta')}</h2>
          <p style={{ color: 'var(--text-soft)' }}>{tr(pg.body)}</p>
          <ShareForm />
        </section>
        <section aria-labelledby="community-h">
          <h2 id="community-h" style={{ fontSize: 'var(--step-2)', marginBottom: 18 }}>{t('communityHeading')}</h2>
          <CommunityList />
        </section>
      </div>
    </>
  );
}

export function Contact() {
  const { doc } = useSite();
  const { t, tr } = useT();
  const pg = doc.pages.contact;
  return (
    <>
      <header className="page-head"><div className="wrap"><span className="ord">{tr(pg.lede)}</span><h1>{tr(pg.title)}</h1><p className="lede">{tr(pg.body)}</p></div></header>
      <div className="wrap cols">
        <div className="mail-card">
          <p style={{ margin: '0 0 8px', color: 'var(--text-soft)' }}>{t('writeDirect')}</p>
          <a className="mail" href={`mailto:${doc.contact.email}`}>{doc.contact.email}</a>
          <p style={{ marginTop: 18, fontSize: 'var(--step--1)', color: 'var(--text-soft)' }}>{t('messageNote')}</p>
        </div>
        <ContactForm />
      </div>
    </>
  );
}

export function Legal({ page }: { page: 'privacy' | 'rights' | 'terms' }) {
  const { doc } = useSite();
  const { tr } = useT();
  const pg = doc.pages[page];
  return (
    <>
      <header className="page-head"><div className="wrap"><h1>{tr(pg.title)}</h1></div></header>
      <div className="wrap" style={{ paddingBottom: 72 }}><div className="prose"><p>{tr(pg.body)}</p></div></div>
    </>
  );
}

export function NotFound() {
  const { t, href } = useT();
  return (
    <div className="center-msg"><div>
      <div className="leaf"><Icon.leaf /></div>
      <h1 style={{ fontSize: 'var(--step-3)', marginBottom: 16 }}>{t('notFound')}</h1>
      <Link className="btn" href={href('/')}>{t('backHome')}</Link>
    </div></div>
  );
}

export { trl };
