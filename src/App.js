/* eslint-disable no-undef */
/* eslint-disable no-unused-vars */
import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, onSnapshot, updateDoc, increment, deleteDoc, writeBatch } from 'firebase/firestore';
import { 
  Camera, Film, Clock, Award, CheckCircle, Calendar, 
  Zap, Plus, Trash2, Eye, Edit3, Save, 
  Settings, Copy, Share2, AlertCircle, List, ArrowLeft,
  Check, Lock, XCircle, MessageCircle, Trash, Star, Quote,
  Play, Link as LinkIcon, HelpCircle, ShieldCheck, Map,
  LockKeyhole, Sparkles, Youtube, RefreshCw, Power, ExternalLink
} from 'lucide-react';

// --- FIREBASE CONFIGURATION ---
const firebaseConfig = {
  apiKey: "AIzaSyBV0W6ytsKw5uU32IZn2sOSp8IjwmT0nvs",
  authDomain: "wedding-quote-app.firebaseapp.com",
  projectId: "wedding-quote-app",
  storageBucket: "wedding-quote-app.appspot.com",
  messagingSenderId: "1019978209954",
  appId: "1:1019978209954:web:2ce6ebdb1b42c0b7d495fb",
  measurementId: "G-MK289KSHB8"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- STAGING DETECTION ---
// Preview deploys (any branch other than main) and localhost use a separate data space,
// so testing (e.g. bulk delete) can never touch real client quotes.
const HOSTNAME = typeof window !== 'undefined' ? window.location.hostname : '';
const IS_STAGING =
  process.env.REACT_APP_VERCEL_ENV === 'preview' ||
  (HOSTNAME.includes('-git-') && !HOSTNAME.includes('-git-main-')) ||
  HOSTNAME === 'localhost' ||
  HOSTNAME === '127.0.0.1';
// --- ADMIN ACCESS ---
// Only these Google accounts can open the dashboard. (Lowercase.)
const ADMIN_EMAILS = ['thesparkstudios1@gmail.com'];

const PROD_APP_ID = 'the-spark-studios-quotes';
const STAGING_APP_ID = 'the-spark-studios-quotes-staging';
const finalAppId = typeof __app_id !== 'undefined' ? __app_id : (IS_STAGING ? STAGING_APP_ID : PROD_APP_ID);

const parsePrice = (value) => {
  const n = Number(String(value ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const DAY_MS = 24 * 60 * 60 * 1000;

// Expiry counts from the last "reset expiry", falling back to the created date.
// (Resetting no longer overwrites createdAt, so the created date stays true.)
const getExpiryBase = (quote) => quote?.expiresFrom || quote?.createdAt || Date.now();

// <input type="date"> helpers. Timestamps are stored as ms; wedding dates as "YYYY-MM-DD".
const toInputDate = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const fromInputDate = (value) => {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12).getTime(); // noon, so time zones never shift the day
};

const formatShortDate = (value) => {
  if (!value) return '—';
  const ts = typeof value === 'string' ? fromInputDate(value) : value;
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
};

const formatMoney = (value) =>
  new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(value || 0);
const WHATSAPP_NUMBER = "16478633135";
const EXPIRY_DAYS = 30;
const LOGO_URL = "https://thesparkstudios.ca/wp-content/uploads/2025/01/logo@2x.png";
const WAQAR_PHOTO = "https://thesparkstudios.ca/wp-content/uploads/2026/04/waqar1.jpeg";

// --- Google Reviews Badge ---
const GoogleReviewsBadge = () => (
  <div className="inline-flex items-center gap-3 bg-white border border-slate-100 rounded-2xl px-5 py-3 shadow-sm mx-auto">
    <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
    <div className="flex items-center gap-1">
      {[...Array(5)].map((_, i) => <Star key={i} size={13} fill="#C5A059" className="text-[#C5A059]" />)}
    </div>
    <span className="text-[10px] font-black text-slate-500 tracking-[0.2em] uppercase">Google Reviews</span>
  </div>
);

// --- Review Carousel ---
const ReviewCarousel = ({ reviews }) => {
  const [current, setCurrent] = useState(0);
  const total = reviews.length;
  const prev = () => setCurrent((c) => (c - 1 + total) % total);
  const next = () => setCurrent((c) => (c + 1) % total);
  const review = reviews[current];

  return (
    <div className="relative max-w-3xl mx-auto">
      <div className="relative bg-white rounded-[3rem] border border-slate-50 shadow-sm overflow-hidden p-12 md:p-16 min-h-[320px] flex flex-col justify-between">
        <Quote className="absolute top-10 left-10 text-slate-50" size={80} strokeWidth={0.5} />
        
        {/* Stars */}
        <div className="flex gap-1 mb-6 relative z-10">
          {[...Array(5)].map((_, i) => <Star key={i} size={14} fill="#C5A059" className="text-[#C5A059]" />)}
        </div>

        {/* Review text */}
        <div className="relative z-10 flex-1">
          <p className="text-xl md:text-2xl text-[#333333] leading-[1.8] italic font-serif font-medium">"{review.text}"</p>
        </div>

        {/* Author row */}
        <div className="relative z-10 flex items-center gap-5 border-t border-slate-50 pt-8 mt-8">
          {review.couplePhoto ? (
            <img 
              src={review.couplePhoto} 
              alt={review.author}
              className="w-14 h-14 rounded-full object-cover border-2 border-[#C5A059]/30 shrink-0"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#C5A059]/10 border-2 border-[#C5A059]/20 flex items-center justify-center shrink-0">
              <span className="text-[#C5A059] font-black text-lg font-sans">{review.author?.charAt(0) || '★'}</span>
            </div>
          )}
          <div>
            <p className="font-black text-[12px] uppercase tracking-[0.3em] text-[#C5A059] font-sans leading-none">{review.author}</p>
            {review.wedding && <p className="text-[10px] text-slate-400 tracking-widest uppercase font-black mt-1">{review.wedding}</p>}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <GoogleReviewsBadge />
          </div>
        </div>
      </div>

      {/* Navigation */}
      {total > 1 && (
        <div className="flex items-center justify-center gap-6 mt-10">
          <button
            onClick={prev}
            className="w-12 h-12 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-[#C5A059] hover:border-[#C5A059] hover:text-white text-slate-500 transition-all shadow-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div className="flex gap-2">
            {reviews.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                className={`w-2 h-2 rounded-full transition-all ${i === current ? 'bg-[#C5A059] w-6' : 'bg-slate-200'}`}
              />
            ))}
          </div>
          <button
            onClick={next}
            className="w-12 h-12 rounded-full border border-slate-200 bg-white flex items-center justify-center hover:bg-[#C5A059] hover:border-[#C5A059] hover:text-white text-slate-500 transition-all shadow-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      )}
    </div>
  );
};

// =====================================================================
// CINEMATIC LAYER — intro title sequence, video hero, scroll reveals
// =====================================================================

// Studio reel ("reel2024") hosted on Wistia — same clip as the website background.
const HERO_VIDEO = {
  mobile: 'https://embed-ssl.wistia.com/deliveries/bc71f35034cb592dc44ccbd6bba8beadf4e1d072/file.mp4',  // 540p · ~10.6 MB
  desktop: 'https://embed-ssl.wistia.com/deliveries/5f0016d726710637149482d19f02314317df64b9/file.mp4'  // 720p · ~17.4 MB
};

// Default personal note shown under "A Note From Waqar" on new quotes.
const DEFAULT_PERSONAL_NOTE = "Congratulations on your wedding. I'd love to jump on a quick 15-minute call so I can make sure the quote actually fits what you're envisioning — there's a big difference between coverage and a cinematic story, and I want to make sure what I have quoted is the right fit for you.\n\nLooking forward!";

// "Katrina's Mehndi" -> "Katrina"; "Ayesha & Imran" stays as is.
const deriveGreetingName = (clientName = '') => {
  const name = String(clientName).trim();
  const m = name.match(/^(.+?)['\u2019]s\b/);
  return (m ? m[1] : name).trim();
};

// Intro style used on the live site. On staging a switcher lets you compare.
const DEFAULT_INTRO_STYLE = 'fade'; // 'letterbox' | 'fade' | 'off'

const prefersReducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
};

const prefersSaveData = () => {
  try { return !!(navigator.connection && navigator.connection.saveData); } catch (e) { return false; }
};

const safeSession = {
  get: (k) => { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { window.sessionStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }
};

// Fades + lifts its content in the first time it scrolls into view.
const Reveal = ({ children, delay = 0, className = '', style = {} }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShown(true);
        io.disconnect();
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={`reveal ${shown ? 'reveal-in' : ''} ${className}`} style={{ ...style, transitionDelay: shown ? `${delay}ms` : '0ms' }}>
      {children}
    </div>
  );
};

// Counts "150+" up from 0 when it scrolls into view. Non-numeric values render as-is.
const CountUp = ({ value, duration = 1600 }) => {
  const match = String(value).match(/^(\d+)(.*)$/);
  const target = match ? Number(match[1]) : null;
  const suffix = match ? match[2] : '';
  const ref = useRef(null);
  const [n, setN] = useState(() => (target === null || prefersReducedMotion() ? target : 0));

  useEffect(() => {
    if (target === null || prefersReducedMotion()) return undefined;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setN(target); return undefined; }
    let raf;
    const finish = () => setN(target);
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    window.addEventListener('beforeprint', finish);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener('beforeprint', finish);
    };
  }, [target, duration]);

  if (target === null) return <span>{value}</span>;
  return <span ref={ref}>{n}{suffix}</span>;
};

// Opening title sequence. Tap / click / any key skips it.
const CinematicIntro = ({ variant, clientName, onReveal, onDone }) => {
  const doneRef = useRef(onDone);
  const revealRef = useRef(onReveal);
  doneRef.current = onDone;
  revealRef.current = onReveal;

  useEffect(() => {
    const finish = () => { revealRef.current(); doneRef.current(); };
    // The hero's own title starts fading in while the intro is still leaving, so there's no empty beat.
    const revealTimer = setTimeout(() => revealRef.current(), variant === 'fade' ? 2500 : 3100);
    const doneTimer = setTimeout(finish, variant === 'fade' ? 3600 : 4000);
    window.addEventListener('keydown', finish);
    return () => {
      clearTimeout(revealTimer);
      clearTimeout(doneTimer);
      window.removeEventListener('keydown', finish);
    };
  }, [variant]);

  const name = clientName || '';

  if (variant === 'fade') {
    return (
      <div className="intro-overlay intro-fade" onClick={() => { revealRef.current(); doneRef.current(); }} role="button" aria-label="Skip intro" tabIndex={0}>
        <div className="intro-content">
          <img src={LOGO_URL} alt="" className="intro-logo" />
          <p className="intro-eyebrow">A Bespoke Proposal For</p>
          <h1 className="intro-name intro-name-letters" aria-label={name}>
            {name.split('').map((ch, i) => (
              <span key={i} aria-hidden="true" style={{ animationDelay: `${900 + i * 55}ms` }}>{ch === ' ' ? ' ' : ch}</span>
            ))}
          </h1>
          <div className="intro-rule" />
        </div>
        <span className="intro-skip">Tap to skip</span>
      </div>
    );
  }

  return (
    <div className="intro-overlay intro-letterbox" onClick={() => { revealRef.current(); doneRef.current(); }} role="button" aria-label="Skip intro" tabIndex={0}>
      <div className="intro-bar intro-bar-top" />
      <div className="intro-bar intro-bar-bottom" />
      <div className="intro-content">
        <img src={LOGO_URL} alt="" className="intro-logo" />
        <p className="intro-eyebrow">A Bespoke Proposal For</p>
        <h1 className="intro-name intro-name-credit">{name}</h1>
        <div className="intro-rule" />
      </div>
      <span className="intro-skip">Tap to skip</span>
    </div>
  );
};

// Background reel behind the couple's name. The photo shows until the video can play,
// and stays if the video is blocked, the phone saves data, or motion is reduced.
const HeroMedia = ({ image, useVideo }) => {
  const videoRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);
  const [isSmall] = useState(() => {
    try { return window.matchMedia('(max-width: 767px)').matches; } catch (e) { return false; }
  });

  useEffect(() => {
    const v = videoRef.current;
    if (!useVideo || !v) return;
    v.muted = true;          // iOS only autoplays muted video, and React doesn't set the attribute
    v.defaultMuted = true;
    const p = v.play();
    if (p && p.catch) p.catch(() => { /* autoplay blocked: the photo stays */ });
  }, [useVideo]);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden bg-black">
      <div className="hero-kenburns absolute inset-0">
        <img src={image} alt="" className="absolute inset-0 w-full h-full object-cover" />
        {useVideo && (
          <video
            ref={videoRef}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1500ms] no-print ${videoReady ? 'opacity-100' : 'opacity-0'}`}
            src={isSmall ? HERO_VIDEO.mobile : HERO_VIDEO.desktop}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onPlaying={() => setVideoReady(true)}
          />
        )}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/35 to-black/85" />
      <div className="absolute inset-0 hero-vignette" />
    </div>
  );
};

const App = () => {
  const isDirectClientLink = window.location.hash.startsWith('#/quote/');
  
  const [view, setView] = useState(isDirectClientLink ? 'preview' : 'dashboard'); 
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedQuotes, setSavedQuotes] = useState([]);
  const [currentQuoteId, setCurrentQuoteId] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [notFound, setNotFound] = useState(false); 
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [fbError, setFbError] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [signingIn, setSigningIn] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(isDirectClientLink); 
  const [isAdmin, setIsAdmin] = useState(false); 
  const [deletingId, setDeletingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [videoStarted, setVideoStarted] = useState(false);

  // Cinematic opening
  const [quoteReady, setQuoteReady] = useState(!isDirectClientLink); // hide the page until the real quote has loaded
  const [introStyle, setIntroStyle] = useState(DEFAULT_INTRO_STYLE);
  const [introPlaying, setIntroPlaying] = useState(false);
  const [introKey, setIntroKey] = useState(0);
  const [heroRevealed, setHeroRevealed] = useState(false);

  // Booking tracker
  const [bookingId, setBookingId] = useState(null);
  const [bookingAmount, setBookingAmount] = useState('');
  const [bookingWeddingDate, setBookingWeddingDate] = useState('');
  const [quoteFilter, setQuoteFilter] = useState('all'); // 'all' | 'open' | 'booked'
  const [sortBy, setSortBy] = useState('updated'); // 'updated' | 'created-desc' | 'created-asc' | 'amount-desc' | 'name'

  // Bookings report
  const [reportYear, setReportYear] = useState('all');
  const [reportGroupBy, setReportGroupBy] = useState('wedding'); // 'wedding' | 'booked'
  const [reportSaving, setReportSaving] = useState(null);

  // Bulk selection
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const initialProposalState = {
    isActive: true,
    clientName: "Ayushi & Family",
    visionStatement: DEFAULT_PERSONAL_NOTE,
    greetingName: "",
    heroImage: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&q=80&w=2000",
    loomUrl: "", 
    showVideoInvite: true,
    videoInviteText: "Hey Ayushi, watch this first",
    createdAt: Date.now(),
    views: 0,
    lastViewedAt: null,
    days: [
      { id: 1, label: "Pre-Wedding", date: "April 2026", desc: "Engagement Shoot", icon: "Calendar", highlight: false },
      { id: 2, label: "May 8th", date: "Friday", desc: "4 Hours Coverage", icon: "Clock", highlight: false },
      { id: 3, label: "May 9th", date: "Saturday", desc: "4 Hours Photo + Video", icon: "Film", highlight: false },
      { id: 4, label: "May 10th", date: "Sunday", desc: "Full Day Coverage", icon: "Zap", highlight: true },
    ],
    packages: [
      {
        id: 1,
        name: "Essential",
        price: "$9,650",
        description: "For couples who want their day beautifully documented — every moment captured with care, delivered with artisan quality.",
        isVisible: true,
        isHighlighted: false,
        deliveryTimeline: "3–4 Months",
        features: [
          "1 Professional Lead Photographer (single camera)",
          "1 Professional Lead Videographer (single camera)",
          "2-4 Minutes Combined Highlight Film",
          "Full-Length Edited Documentary",
          "600-800 Professionally Edited Photos",
          "Online Digital Gallery",
          "Pre-event location photoshoot — not included"
        ]
      },
      {
        id: 2,
        name: "Signature",
        price: "$11,550",
        description: "Our most sought-after experience — cinematic storytelling across multiple angles, aerial perspectives, and a complimentary pre-event photoshoot woven into your film. This is where memories become art.",
        isVisible: true,
        isHighlighted: true,
        deliveryTimeline: "3–5 Months",
        features: [
          "1 Professional Lead Photographer (2 Cameras / More Coverage)",
          "1 Professional Lead Videographer (with Multiple camera angles)",
          "Cinematic Highlight Film (each day)",
          "Full-Length Edited Documentary (each day)",
          "Unlimited Professionally Edited Photos",
          "Aerial Drone Cinematography",
          "Online Digital Gallery",
          "Complimentary photoshoot prior to the event date"
        ]
      },
      {
        id: 3,
        name: "Legacy",
        price: "$13,950",
        description: "For couples who want absolutely everything — an expanded production team, guaranteed delivery timelines, exclusive extras, and a level of detail that leaves nothing to chance. The complete Spark Studios experience.",
        isVisible: true,
        isHighlighted: false,
        deliveryTimeline: "6 Weeks Guaranteed",
        features: [
          "Everything in Signature",
          "Expanded Production Team (5 hours of second team)",
          "Guaranteed 6-Week Digital Delivery",
          "Instagram Cinematic Teasers",
          "Raw photos within 24 hours",
          "Expanded 2 hour E-shoot with photo and video",          
        ]
      }
    ],
    reviews: [
      { 
        id: 1, 
        author: "Zeewarad", 
        wedding: "Nikkah & Pre-Shoot",
        couplePhoto: "",
        text: "Choosing Spark Studios to cover my event was one of the best decisions I have ever made. Waqar is truly a gem of a person and so easy to work with." 
      },
      { 
        id: 2, 
        author: "Hanni", 
        wedding: "Wedding",
        couplePhoto: "",
        text: "We are beyond happy with our wedding photos and videos. This team is incredibly talented, made us feel so comfortable in front of the camera, and truly brought our dream wedding to life." 
      },
      {
        id: 3,
        author: "Hafsa",
        wedding: "Wedding",
        couplePhoto: "",
        text: "They handled our event beautifully with exceptional professionalism. The photographer and videographer did an incredible job capturing every special moment. The entire experience was seamless and stress-free from start to finish."
      },
      {
        id: 4,
        author: "Haider",
        wedding: "Photo & Video Package",
        couplePhoto: "",
        text: "Waqar and his team are doing amazing work. Professional, great communication, and the picture quality was incredible. I expected one video — they delivered four, each with separate event highlights. The music selections were spot on. Would easily recommend them to anyone. You won't be disappointed."
      }
    ],
    workLinks: [
      { id: 1, title: "Private Cinema Playlist", url: "https://www.youtube.com/playlist?list=PL7sciwbrUIXV51kVZ5ooqXdMh0BuP8709", note: "Private Gallery" },
      { id: 2, title: "Official Studio Portfolio", url: "https://thesparkstudios.ca/portfolio/", note: "Locked Code: SPARK123" }
    ]
  };

  const buildFreshProposalState = (overrides = {}) => {
    const now = Date.now();
    const base = JSON.parse(JSON.stringify(initialProposalState));

    return {
      ...base,
      ...overrides,
      createdAt: overrides.createdAt ?? now,
      updatedAt: overrides.updatedAt ?? now,
      views: overrides.views ?? 0,
      lastViewedAt: overrides.lastViewedAt ?? null,
      days: (overrides.days || base.days).map((day, index) => ({ ...day, id: now + index + 1 })),
      packages: (overrides.packages || base.packages).map((pkg, index) => ({ ...pkg, id: now + 100 + index, features: [...pkg.features] })),
      reviews: (overrides.reviews || base.reviews).map((review, index) => ({ ...review, id: now + 200 + index })),
      workLinks: (overrides.workLinks || base.workLinks).map((link, index) => ({ ...link, id: now + 300 + index }))
    };
  };

  const [proposalData, setProposalData] = useState(() => buildFreshProposalState());

  useEffect(() => {
    if (view === 'preview' && proposalData.clientName) {
      document.title = `The Spark Studios | Proposal for ${proposalData.clientName}`;
    } else if (view === 'editor') {
      document.title = `Editor | ${proposalData.clientName}`;
    } else if (view === 'report') {
      document.title = "Spark Portal | Bookings Report";
    } else {
      document.title = "Spark Portal | Dashboard";
    }
  }, [view, proposalData.clientName]);

  // Decide whether the opening title sequence plays. Live site: once per quote per visit.
  // Staging: every time, so the styles can be compared.
  useEffect(() => {
    if (view !== 'preview' || !quoteReady || notFound) return;
    const seenKey = `spark-intro-${currentQuoteId || 'preview'}`;
    const skip = introStyle === 'off' || prefersReducedMotion() || (!IS_STAGING && safeSession.get(seenKey));
    if (skip) {
      setIntroPlaying(false);
      setHeroRevealed(true);
      return;
    }
    safeSession.set(seenKey, '1');
    window.scrollTo(0, 0);
    setHeroRevealed(false);
    setIntroPlaying(true);
  }, [view, quoteReady, notFound, currentQuoteId, introStyle, introKey]);

  // No scrolling underneath the intro.
  useEffect(() => {
    if (!introPlaying) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [introPlaying]);

  const finishIntro = () => {
    setIntroPlaying(false);
    setHeroRevealed(true);
  };

  const openWhatsApp = (msg) => {
    const encoded = encodeURIComponent(msg);
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encoded}`, '_blank');
  };

  useEffect(() => {
    // Clients get a silent anonymous session; the studio signs in with Google.
    // We wait for Firebase to restore any saved session before signing in anonymously,
    // otherwise an anonymous sign-in would replace a saved Google login.
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (!u) {
        try {
          await signInAnonymously(auth);
        } catch (err) {
          setFbError("Auth failed.");
          setLoading(false);
        }
        return;
      }

      if (!u.isAnonymous) {
        const email = (u.email || '').toLowerCase();
        if (!ADMIN_EMAILS.includes(email)) {
          setAuthError(`${u.email || 'That account'} doesn't have access to the Spark Portal.`);
          setIsAdmin(false);
          await signOut(auth); // falls back to an anonymous session on the next callback
          return;
        }
        setAuthError(null);
        setIsAdmin(true);
        setIsUnlocked(true);
      } else {
        setIsAdmin(false);
        setIsUnlocked(window.location.hash.startsWith('#/quote/'));
      }

      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const checkHash = async () => {
      const hash = window.location.hash;
      if (hash.startsWith('#/quote/')) {
        const id = hash.replace('#/quote/', '');
        if (view === 'editor' && currentQuoteId === id) return;

        setCurrentQuoteId(id);
        if (!user) return; 
        try {
          const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', id);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            
            if (data.isActive === false && !isAdmin) {
              setNotFound(true);
              setIsUnlocked(true);
              setView('preview');
              setQuoteReady(true);
              return;
            }

            setProposalData(data);
            setNotFound(false);
            setIsExpired(Date.now() > getExpiryBase(data) + (EXPIRY_DAYS * DAY_MS));
            setIsUnlocked(true);
            setView('preview');
            setQuoteReady(true);
            if (!isAdmin) {
              updateDoc(docRef, { views: increment(1), lastViewedAt: Date.now() }).catch(() => {});
            }
          } else {
            setNotFound(true);
            setIsUnlocked(true);
            setView('preview');
            setQuoteReady(true);
          }
        } catch (err) {
          console.error(err);
          setNotFound(true);
          setIsUnlocked(true);
          setView('preview');
          setQuoteReady(true);
        }
      }
    };
    if (user) checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, [user, isAdmin, view, currentQuoteId]); 

  useEffect(() => {
    if (!user || !isAdmin || view === 'preview') return;
    const q = collection(db, 'artifacts', finalAppId, 'public', 'data', 'quotes');
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const quotes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setSavedQuotes(quotes);
    }, (err) => { setFbError("Rules denied."); });
    return () => unsubscribe();
  }, [user, isAdmin, view]);

  const toggleQuoteActive = async (quoteId, currentStatus) => {
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', quoteId);
      await updateDoc(docRef, { isActive: !currentStatus });
    } catch (err) {
      setFbError("Update failed.");
    }
  };

  const resetExpiry = async (quoteId) => {
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', quoteId);
      const newCreatedAt = Date.now();
      await updateDoc(docRef, { expiresFrom: newCreatedAt, isActive: true });
      if (currentQuoteId === quoteId) {
        setProposalData(prev => ({ ...prev, expiresFrom: newCreatedAt, isActive: true }));
        setIsExpired(false);
      }
    } catch (err) {
      setFbError("Expiry reset failed.");
    }
  };

  const slugify = (value = '') => {
    const slug = value
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\(copy(?:\s+\d+)?\)/gi, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return slug || 'quote';
  };

  const generateUniqueQuoteId = (name, excludedId = null) => {
    const existingIds = new Set(savedQuotes.map((quote) => quote.id).filter((id) => id && id !== excludedId));
    const baseSlug = slugify(name);
    let candidate = baseSlug;
    let counter = 2;

    while (existingIds.has(candidate)) {
      candidate = `${baseSlug}-${counter}`;
      counter += 1;
    }

    return candidate;
  };

  const generateDuplicateClientName = (name = 'Untitled Proposal') => {
    const trimmedName = name.trim() || 'Untitled Proposal';
    const match = trimmedName.match(/^(.*?)(?:\s+\(Copy(?:\s+(\d+))?\))$/i);

    if (!match) return `${trimmedName} (Copy)`;

    const rootName = match[1].trim();
    const nextNumber = match[2] ? Number(match[2]) + 1 : 2;
    return `${rootName} (Copy ${nextNumber})`;
  };

  const getQuoteStatus = (quote) => {
    if (quote.booked) {
      return { label: 'Booked', className: 'bg-[#C5A059] text-white border border-[#C5A059]' };
    }

    if (quote.isActive === false) {
      return { label: 'Inactive', className: 'bg-slate-200 text-slate-500 border border-slate-300' };
    }
    
    const created = quote.createdAt || 0;
    const updated = quote.updatedAt || created;
    const expiryTime = (quote.expiresFrom || created) + (EXPIRY_DAYS * DAY_MS);

    if (created && Date.now() > expiryTime) {
      return { label: 'Expired', className: 'bg-rose-50 text-rose-700 border border-rose-100' };
    }

    if ((quote.views || 0) > 0 || quote.lastViewedAt) {
      return { label: 'Viewed', className: 'bg-emerald-50 text-emerald-700 border border-emerald-100' };
    }

    if (Date.now() - updated > (10 * 60 * 1000)) {
      return { label: 'Sent', className: 'bg-amber-50 text-amber-700 border border-amber-100' };
    }

    return { label: 'Draft', className: 'bg-slate-100 text-slate-700 border border-slate-200' };
  };

  const formatDateTime = (timestamp) => {
    if (!timestamp) return '—';

    return new Date(timestamp).toLocaleString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  };

  const saveQuote = async () => {
    if (!auth.currentUser) return;
    setIsSaving(true);
    const id = currentQuoteId || generateUniqueQuoteId(proposalData.clientName);
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', id);
      const payload = {
        ...proposalData,
        id,
        updatedAt: Date.now(),
        createdAt: proposalData.createdAt || Date.now(),
        views: proposalData.views || 0,
        lastViewedAt: proposalData.lastViewedAt || null
      };
      await setDoc(docRef, payload);
      setCurrentQuoteId(id);
      setProposalData(payload);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 3000);
    } catch (err) {
      setFbError("Save failed.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteDoc(doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', id));

      if (currentQuoteId === id) {
        window.location.hash = '';
        setCurrentQuoteId(null);
        setProposalData(buildFreshProposalState());
        setIsExpired(false);
        setNotFound(false);
        setView('dashboard');
      }

      setDeletingId(null);
      setFbError(null);
    } catch (err) {
      setFbError("Delete failed.");
    }
  };

  // --- Booking tracker ---
  const getSuggestedAmount = (quote) => {
    const visible = (quote.packages || []).filter((p) => p.isVisible !== false);
    const pick = visible.find((p) => p.isHighlighted) || visible[0];
    const amount = pick ? parsePrice(pick.price) : 0;
    return amount ? String(amount) : '';
  };

  const startBooking = (quote) => {
    setBookingId(quote.id);
    setBookingAmount(quote.booked && quote.bookedAmount ? String(quote.bookedAmount) : getSuggestedAmount(quote));
    setBookingWeddingDate(quote.weddingDate || '');
  };

  const cancelBooking = () => {
    setBookingId(null);
    setBookingAmount('');
    setBookingWeddingDate('');
  };

  const confirmBooking = async (quote) => {
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', quote.id);
      await updateDoc(docRef, {
        booked: true,
        bookedAmount: parsePrice(bookingAmount),
        bookedAt: quote.booked && quote.bookedAt ? quote.bookedAt : Date.now(),
        weddingDate: bookingWeddingDate || null
      });
      cancelBooking();
      setFbError(null);
    } catch (err) {
      setFbError('Booking update failed.');
    }
  };

  // Saves one field from the bookings report (amount, wedding date or booked date).
  const updateBookingField = async (quote, field, rawValue) => {
    let value;
    if (field === 'bookedAmount') value = parsePrice(rawValue);
    else if (field === 'bookedAt') value = fromInputDate(rawValue);
    else if (field === 'weddingDate') value = rawValue || null;
    else return;

    const current = field === 'bookedAmount' ? Number(quote.bookedAmount) || 0 : (quote[field] ?? null);
    if (value === current) return;
    if (field === 'bookedAt' && !value) return; // a booking always keeps a booked date

    setReportSaving(`${quote.id}:${field}`);
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', quote.id);
      await updateDoc(docRef, { [field]: value });
      setFbError(null);
    } catch (err) {
      setFbError('Could not save that change.');
    } finally {
      setReportSaving(null);
    }
  };

  const unmarkBooked = async (quoteId) => {
    try {
      const docRef = doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', quoteId);
      await updateDoc(docRef, { booked: false, bookedAmount: null, bookedAt: null });
      cancelBooking();
      setFbError(null);
    } catch (err) {
      setFbError('Booking update failed.');
    }
  };

  // --- Bulk selection ---
  const toggleSelect = (id) => {
    setConfirmBulk(false);
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setConfirmBulk(false);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    try {
      // Firestore batches hold up to 500 writes; chunk to be safe.
      for (let i = 0; i < selectedIds.length; i += 400) {
        const batch = writeBatch(db);
        selectedIds.slice(i, i + 400).forEach((id) => {
          batch.delete(doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', id));
        });
        await batch.commit();
      }

      if (selectedIds.includes(currentQuoteId)) {
        setCurrentQuoteId(null);
        setProposalData(buildFreshProposalState());
      }

      exitSelectMode();
      setFbError(null);
    } catch (err) {
      setFbError('Bulk delete failed.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleDuplicate = async (quote) => {
    if (!auth.currentUser) return;

    try {
      const duplicateClientName = generateDuplicateClientName(quote.clientName || 'Untitled Proposal');
      const duplicateId = generateUniqueQuoteId(duplicateClientName, quote.id);
      const duplicatedQuote = buildFreshProposalState({
        ...quote,
        id: duplicateId,
        clientName: duplicateClientName,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        views: 0,
        lastViewedAt: null,
        booked: false,
        bookedAmount: null,
        bookedAt: null,
        weddingDate: null,
        expiresFrom: null
      });

      await setDoc(doc(db, 'artifacts', finalAppId, 'public', 'data', 'quotes', duplicateId), duplicatedQuote);
      setProposalData(duplicatedQuote);
      setCurrentQuoteId(duplicateId);
      setIsExpired(false);
      setNotFound(false);
      setFbError(null);
      window.location.hash = '';
      setView('editor');
    } catch (err) {
      setFbError('Duplicate failed.');
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      setView('dashboard');
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code === 'auth/unauthorized-domain') {
        setAuthError("This web address isn't on Firebase's list of authorized domains yet.");
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in window. Allow pop-ups for this site and try again.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('Google sign-in is not enabled in Firebase yet.');
      } else {
        setAuthError('Google sign-in failed. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    exitSelectMode();
    cancelBooking();
    setSavedQuotes([]);
    await signOut(auth);
  };

  const getTimeAgo = (timestamp) => {
    if (!timestamp) return "Never";
    const diff = Math.floor((Date.now() - timestamp) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
    return `${Math.floor(diff/86400)}d ago`;
  };

  const filteredQuotes = savedQuotes
    .filter((quote) => (quote.clientName || '').toLowerCase().includes(searchTerm.toLowerCase().trim()))
    .filter((quote) => {
      if (quoteFilter === 'booked') return !!quote.booked;
      if (quoteFilter === 'open') return !quote.booked;
      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'created-desc': return (b.createdAt || 0) - (a.createdAt || 0);
        case 'created-asc': return (a.createdAt || 0) - (b.createdAt || 0);
        case 'amount-desc': return (Number(b.bookedAmount) || 0) - (Number(a.bookedAmount) || 0) || (b.updatedAt || 0) - (a.updatedAt || 0);
        case 'name': return (a.clientName || '').localeCompare(b.clientName || '');
        default: return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
    });

  // --- Bookings report ---
  const getReportYear = (quote) => {
    if (reportGroupBy === 'wedding') return quote.weddingDate ? quote.weddingDate.slice(0, 4) : 'none';
    return quote.bookedAt ? String(new Date(quote.bookedAt).getFullYear()) : 'none';
  };
  const reportYearSummary = (() => {
    const map = {};
    savedQuotes.filter((q) => q.booked).forEach((q) => {
      const y = getReportYear(q);
      if (!map[y]) map[y] = { year: y, count: 0, total: 0 };
      map[y].count += 1;
      map[y].total += Number(q.bookedAmount) || 0;
    });
    return Object.values(map).sort((a, b) => {
      if (a.year === 'none') return 1;
      if (b.year === 'none') return -1;
      return Number(b.year) - Number(a.year);
    });
  })();
  const reportRows = savedQuotes
    .filter((q) => q.booked && (reportYear === 'all' || getReportYear(q) === reportYear))
    .sort((a, b) => {
      const key = (q) => (reportGroupBy === 'wedding' ? (q.weddingDate ? fromInputDate(q.weddingDate) : Infinity) : (q.bookedAt || Infinity));
      return key(a) - key(b) || (a.clientName || '').localeCompare(b.clientName || '');
    });
  const reportTotal = reportRows.reduce((sum, q) => sum + (Number(q.bookedAmount) || 0), 0);
  const reportMonths = (() => {
    if (reportYear === 'all' || reportYear === 'none') return [];
    const totals = Array.from({ length: 12 }, (_, i) => ({ month: i, count: 0, total: 0 }));
    reportRows.forEach((q) => {
      const ts = reportGroupBy === 'wedding' ? fromInputDate(q.weddingDate) : q.bookedAt;
      if (!ts) return;
      const m = new Date(ts).getMonth();
      totals[m].count += 1;
      totals[m].total += Number(q.bookedAmount) || 0;
    });
    return totals;
  })();

  const downloadReportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Client', 'Wedding date', 'Booked on', 'Amount (CAD)'];
    const lines = reportRows.map((q) => [
      esc(q.clientName || 'Untitled'),
      esc(q.weddingDate || ''),
      esc(toInputDate(q.bookedAt)),
      Number(q.bookedAmount) || 0
    ].join(','));
    lines.push(['"Total"', '', '', reportTotal].join(','));
    const blob = new Blob([[header.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spark-bookings-${reportYear === 'all' ? 'all-years' : reportYear === 'none' ? 'no-date' : reportYear}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // --- Dashboard stats ---
  const bookedQuotes = savedQuotes.filter((q) => q.booked);
  const bookedRevenue = bookedQuotes.reduce((sum, q) => sum + (Number(q.bookedAmount) || 0), 0);
  // "Sent" = every quote that isn't still a fresh draft (booked ones always count).
  const sentCount = savedQuotes.filter((q) => q.booked || getQuoteStatus(q).label !== 'Draft').length;
  const closeRate = sentCount > 0 ? Math.round((bookedQuotes.length / sentCount) * 100) : null;
  const averageBooking = bookedQuotes.length > 0 ? bookedRevenue / bookedQuotes.length : 0;

  const allVisibleSelected = filteredQuotes.length > 0 && filteredQuotes.every((q) => selectedIds.includes(q.id));
  const toggleSelectAll = () => {
    setConfirmBulk(false);
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredQuotes.some((q) => q.id === id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredQuotes.map((q) => q.id)])));
    }
  };
  const selectedBookedCount = savedQuotes.filter((q) => q.booked && selectedIds.includes(q.id)).length;

  const updateField = (f, v) => setProposalData(prev => ({ ...prev, [f]: v }));
  const updateDay = (id, f, v) => setProposalData(prev => ({ ...prev, days: prev.days.map(d => d.id === id ? { ...d, [f]: v } : d) }));
  const addDay = () => setProposalData(prev => ({ ...prev, days: [...prev.days, { id: Date.now(), label: "New Day", date: "Date", desc: "Service Details", icon: "Clock", highlight: false }] }));
  const removeDay = (id) => setProposalData(prev => ({ ...prev, days: prev.days.filter(d => d.id !== id) }));
  const updatePackage = (id, f, v) => setProposalData(prev => ({ ...prev, packages: prev.packages.map(p => p.id === id ? { ...p, [f]: v } : p) }));
  const updatePackageFeatures = (id, arr) => setProposalData(prev => ({ ...prev, packages: prev.packages.map(p => p.id === id ? { ...p, features: arr } : p) }));
  const updateWorkLink = (id, f, v) => setProposalData(prev => ({ ...prev, workLinks: prev.workLinks.map(l => l.id === id ? { ...l, [f]: v } : l) }));
  const updateReview = (id, f, v) => setProposalData(prev => ({ ...prev, reviews: prev.reviews.map(r => r.id === id ? { ...r, [f]: v } : r) }));

  const createNew = () => {
    window.location.hash = '';
    setCurrentQuoteId(null);
    setProposalData(buildFreshProposalState());
    setIsExpired(false);
    setNotFound(false);
    setFbError(null);
    setView('editor');
  };

  const IconMap = { Calendar: <Calendar size={18} />, Clock: <Clock size={18} />, Film: <Film size={18} />, Zap: <Zap size={18} />, Camera: <Camera size={18} /> };

  if (!isUnlocked && !loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d0d0d] px-6 font-sans leading-relaxed">
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300..700;1,300..700&family=Montserrat:wght@100..900&display=swap');
          .font-serif { font-family: 'Cormorant Garamond', serif !important; }
          .font-sans { font-family: 'Montserrat', sans-serif !important; }
        `}</style>
        <div className="max-w-md w-full bg-white p-12 rounded-[3rem] shadow-2xl text-center">
          <div className="w-20 h-20 bg-slate-50 text-slate-800 rounded-3xl flex items-center justify-center mx-auto mb-10 border border-slate-100 shadow-sm"><Lock size={32} strokeWidth={1.5} /></div>
          <h2 className="text-3xl font-light mb-2 text-slate-950 uppercase font-serif">Spark Portal</h2>
          <p className="text-slate-400 text-[10px] mb-10 tracking-[0.3em] uppercase font-sans font-black">Internal Studio Access</p>
          {authError && (
            <div className="mb-6 p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-700 text-xs font-bold flex items-start gap-2 text-left">
              <AlertCircle size={14} className="shrink-0 mt-0.5"/>{authError}
            </div>
          )}
          <button
            onClick={handleGoogleLogin}
            disabled={signingIn}
            className="w-full flex items-center justify-center gap-3 bg-slate-950 text-white py-5 rounded-2xl hover:bg-slate-800 transition-all uppercase tracking-widest text-xs active:scale-95 font-sans font-black disabled:opacity-60"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </div>
    );
  }

  // Couples see a quiet black screen (not the template quote) until their proposal has loaded.
  if ((loading && isDirectClientLink) || (view === 'preview' && !quoteReady)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <img src={LOGO_URL} alt="The Spark Studios" className="h-12 opacity-60 animate-pulse" style={{ mixBlendMode: 'screen' }} />
      </div>
    );
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-white animate-pulse font-sans font-black tracking-widest uppercase text-slate-400">The Spark Studios</div>;

  return (
    <div className="min-h-screen bg-[#fdfdfc] selection:bg-[#C5A059]/20 font-sans">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300..700;1,300..700&family=Montserrat:wght@100..900&display=swap');
        .font-serif { font-family: 'Cormorant Garamond', serif !important; }
        .font-sans { font-family: 'Montserrat', sans-serif !important; }
        body { font-family: 'Montserrat', sans-serif; -webkit-font-smoothing: antialiased; }
        h1, h2, h3, h4 { font-family: 'Cormorant Garamond', serif !important; }
        .package-card-featured { box-shadow: 0 32px 80px rgba(197,160,89,0.18); }

        /* ---- Scroll reveal ---- */
        .reveal { opacity: 0; transform: translate3d(0, 28px, 0); transition: opacity 1s cubic-bezier(.2,.65,.2,1), transform 1s cubic-bezier(.2,.65,.2,1); }
        .reveal.reveal-in { opacity: 1; transform: none; }

        /* ---- Hero ---- */
        .hero-kenburns { animation: spark-kenburns 16s cubic-bezier(.2,.6,.2,1) forwards; transform-origin: 50% 45%; }
        @keyframes spark-kenburns { from { transform: scale(1.14); } to { transform: scale(1.0); } }
        .hero-vignette { background: radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(0,0,0,.55) 100%); }
        .hero-line { opacity: 0; transform: translate3d(0, 18px, 0); filter: blur(8px); transition: opacity 1.2s ease, transform 1.2s cubic-bezier(.2,.65,.2,1), filter 1.2s ease; }
        .hero-show .hero-line { opacity: 1; transform: none; filter: blur(0); }
        .hero-show .hero-line-2 { transition-delay: .18s; }
        .hero-show .hero-line-3 { transition-delay: .36s; }
        .hero-show .hero-line-4 { transition-delay: .9s; }
        .scroll-cue { position: relative; width: 1px; height: 56px; background: rgba(255,255,255,.18); overflow: hidden; }
        .scroll-cue::after { content: ''; position: absolute; left: 0; top: -40%; width: 1px; height: 40%; background: #C5A059; animation: spark-scroll 2.2s cubic-bezier(.6,0,.4,1) infinite; }
        @keyframes spark-scroll { from { top: -40%; } to { top: 100%; } }

        /* ---- Intro: shared ---- */
        .intro-overlay { position: fixed; inset: 0; z-index: 200; display: flex; align-items: center; justify-content: center; cursor: pointer; overflow: hidden; -webkit-tap-highlight-color: transparent; }
        .intro-content { position: relative; z-index: 2; text-align: center; padding: 0 2rem 4rem; max-width: 56rem; width: 100%; } /* mirrors the hero title block so the names line up */
        .intro-logo { height: 4rem; margin: 0 auto 4rem; mix-blend-mode: screen; opacity: 0; }
        .intro-eyebrow { font-family: 'Montserrat', sans-serif; font-weight: 800; font-size: 10px; letter-spacing: .6em; text-transform: uppercase; color: rgba(255,255,255,.6); margin-bottom: 2rem; line-height: 1rem; opacity: 0; }
        .intro-name { font-family: 'Cormorant Garamond', serif !important; font-style: italic; font-weight: 600; color: #fff; line-height: 1; font-size: 3.75rem; }
        @media (min-width: 768px) { .intro-name { font-size: 6rem; } }
        .intro-rule { position: absolute; bottom: 1.75rem; left: 50%; transform: translateX(-50%); height: 1px; width: 0; background: linear-gradient(90deg, transparent, #C5A059, transparent); }
        .intro-skip { position: absolute; z-index: 3; bottom: 1.5rem; left: 50%; transform: translateX(-50%); font-family: 'Montserrat', sans-serif; font-weight: 700; font-size: 9px; letter-spacing: .4em; text-transform: uppercase; color: rgba(255,255,255,.3); opacity: 0; animation: spark-fade-in .6s ease 1.2s forwards; }
        @keyframes spark-fade-in { to { opacity: 1; } }

        /* ---- Intro A: letterbox (bars close to cinema widescreen, then open) ---- */
        .intro-letterbox { animation: spark-intro-out .01s linear 3.95s forwards; }
        .intro-bar { position: absolute; left: 0; right: 0; height: 50vh; background: #000; z-index: 1; }
        .intro-bar-top { top: 0; animation: spark-bar-top 3.95s cubic-bezier(.7,0,.2,1) forwards; }
        .intro-bar-bottom { bottom: 0; animation: spark-bar-bottom 3.95s cubic-bezier(.7,0,.2,1) forwards; }
        @keyframes spark-bar-top { 0%, 45% { transform: translateY(0); } 62%, 78% { transform: translateY(-76%); } 100% { transform: translateY(-101%); } }
        @keyframes spark-bar-bottom { 0%, 45% { transform: translateY(0); } 62%, 78% { transform: translateY(76%); } 100% { transform: translateY(101%); } }
        .intro-letterbox .intro-logo { animation: spark-in-out-a 3.2s ease .2s forwards; }
        .intro-letterbox .intro-eyebrow { animation: spark-in-out-b 2.6s ease .8s forwards; }
        .intro-letterbox .intro-name-credit { opacity: 0; animation: spark-credit 2.6s cubic-bezier(.2,.65,.2,1) 1.0s forwards; }
        .intro-letterbox .intro-rule { animation: spark-rule 2.2s ease 1.5s forwards; }
        @keyframes spark-in-out-a { 0% { opacity: 0; } 25% { opacity: .9; } 80% { opacity: .9; } 100% { opacity: 0; } }
        @keyframes spark-in-out-b { 0% { opacity: 0; transform: translateY(6px); } 30% { opacity: 1; transform: none; } 80% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes spark-credit { 0% { opacity: 0; letter-spacing: .25em; filter: blur(10px); } 45% { opacity: 1; letter-spacing: 0; filter: blur(0); } 82% { opacity: 1; } 100% { opacity: 0; letter-spacing: 0; } }
        @keyframes spark-rule { 0% { width: 0; opacity: 1; } 45% { width: 160px; opacity: 1; } 85% { width: 160px; opacity: 1; } 100% { width: 160px; opacity: 0; } }
        @keyframes spark-intro-out { to { visibility: hidden; } }

        /* ---- Intro B: fade from black, name written letter by letter ---- */
        .intro-fade { background: #000; animation: spark-fade-away 1.1s ease 2.5s forwards; }
        @keyframes spark-fade-away { to { opacity: 0; visibility: hidden; } }
        .intro-fade .intro-logo { animation: spark-in-out-a 2.6s ease .1s forwards; }
        .intro-fade .intro-eyebrow { animation: spark-in-out-b 2.4s ease .5s forwards; }
        .intro-name-letters span { display: inline-block; opacity: 0; transform: translateY(.25em); filter: blur(6px); animation: spark-letter .7s cubic-bezier(.2,.65,.2,1) forwards; }
        @keyframes spark-letter { to { opacity: 1; transform: none; filter: blur(0); } }
        .intro-fade .intro-rule { animation: spark-rule 2.2s ease 1.2s forwards; }

        @media (prefers-reduced-motion: reduce) {
          .reveal, .hero-line { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
          .hero-kenburns, .scroll-cue::after { animation: none !important; }
          .intro-overlay { display: none !important; }
        }

        @media print {
          .reveal, .hero-line { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
          .intro-overlay, .scroll-cue { display: none !important; }
          .hero-kenburns { animation: none !important; transform: none !important; }
        }
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          section { break-inside: avoid; page-break-inside: avoid; }
          .min-h-screen { min-height: auto !important; }
          .sticky { position: relative !important; }
        }
      `}</style>

      {/* ---- STAGING BANNER ---- */}
      {IS_STAGING && (
        <div className="no-print bg-amber-400 text-amber-950 text-center text-[10px] font-black uppercase tracking-[0.3em] py-2">
          Staging — test data only ({finalAppId})
        </div>
      )}

      {/* ---- ADMIN TOOLBAR ---- */}
      {isAdmin && view !== 'dashboard' && (
        <div className="sticky top-0 z-50 bg-slate-950 text-white px-6 py-3 flex items-center gap-4 text-xs font-sans font-black">
          <button onClick={() => setView('dashboard')} className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors">
            <ArrowLeft size={14}/> Dashboard
          </button>
          <div className="flex-1"/>
          {view === 'preview' && <button onClick={() => setView('editor')} className="no-print flex items-center gap-2 bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl transition-all"><Edit3 size={14}/> Edit</button>}
          {view === 'preview' && <button onClick={() => window.print()} className="no-print flex items-center gap-2 bg-[#C5A059]/20 hover:bg-[#C5A059]/30 text-[#C5A059] px-4 py-2 rounded-xl transition-all"><ExternalLink size={14}/> Save as PDF</button>}
          {view === 'editor' && (
            <>
              <button onClick={() => { if (currentQuoteId) { window.open(`${window.location.origin}${window.location.pathname}#/quote/${currentQuoteId}`, '_blank'); } else { alert('Save the quote first to preview it.'); } }} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl transition-all"><Eye size={14}/> Preview</button>
              <button onClick={saveQuote} disabled={isSaving} className="flex items-center gap-2 bg-[#C5A059] hover:bg-[#b8934d] px-4 py-2 rounded-xl transition-all disabled:opacity-50">
                {isSaving ? <RefreshCw size={14} className="animate-spin"/> : <Save size={14}/>} {isSaving ? 'Saving...' : copyFeedback ? '✓ Saved' : 'Save'}
              </button>
            </>
          )}
        </div>
      )}

      {/* ---- DASHBOARD ---- */}
      {view === 'dashboard' && isAdmin && (
        <div className="min-h-screen bg-slate-50 p-8">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-10">
              <div>
                <h1 className="text-4xl font-serif italic text-slate-950 font-black">Spark Portal</h1>
                <p className="text-[10px] font-black text-slate-400 tracking-[0.4em] uppercase mt-2">Quote Management</p>
                {user?.email && (
                  <p className="text-[10px] font-bold text-slate-400 mt-2">
                    Signed in as {user.email} ·{' '}
                    <button onClick={handleSignOut} className="underline underline-offset-2 hover:text-slate-700">Sign out</button>
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => { exitSelectMode(); cancelBooking(); setView('report'); }}
                  className="flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border bg-white text-slate-600 border-slate-200 hover:border-[#C5A059] hover:text-[#C5A059] transition-all"
                >
                  <Calendar size={16}/> Report
                </button>
                <button
                  onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                  className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border transition-all ${selectMode ? 'bg-slate-950 text-white border-slate-950' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'}`}
                >
                  <CheckCircle size={16}/> {selectMode ? 'Done' : 'Select'}
                </button>
                <button onClick={createNew} className="flex items-center gap-2 bg-slate-950 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-[#C5A059] transition-all">
                  <Plus size={16}/> New Quote
                </button>
              </div>
            </div>

            {/* ---- STATS BAR ---- */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <div className="bg-slate-950 rounded-[1.75rem] p-6 text-white">
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-[#C5A059] mb-3">Booked Revenue</p>
                <p className="text-3xl font-serif italic font-black leading-none">{formatMoney(bookedRevenue)}</p>
              </div>
              <div className="bg-white rounded-[1.75rem] border border-slate-100 p-6">
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400 mb-3">Bookings</p>
                <p className="text-3xl font-serif italic font-black text-slate-950 leading-none">{bookedQuotes.length}</p>
              </div>
              <div className="bg-white rounded-[1.75rem] border border-slate-100 p-6">
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400 mb-3">Close Rate</p>
                <p className="text-3xl font-serif italic font-black text-slate-950 leading-none">{closeRate === null ? '—' : `${closeRate}%`}</p>
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-300 mt-2">{bookedQuotes.length} of {sentCount} sent</p>
              </div>
              <div className="bg-white rounded-[1.75rem] border border-slate-100 p-6">
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400 mb-3">Avg. Booking</p>
                <p className="text-3xl font-serif italic font-black text-slate-950 leading-none">{bookedQuotes.length ? formatMoney(averageBooking) : '—'}</p>
              </div>
            </div>

            {/* ---- SEARCH + FILTER ---- */}
            <div className="flex flex-col md:flex-row md:items-center gap-4 mb-6">
              <input
                type="text"
                placeholder="Search by client name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full max-w-sm px-5 py-3 border border-slate-200 bg-white rounded-2xl text-sm outline-none focus:ring-1 focus:ring-slate-300 font-sans"
              />
              <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-2xl p-1 w-fit">
                {[
                  { key: 'all', label: `All (${savedQuotes.length})` },
                  { key: 'open', label: `Open (${savedQuotes.length - bookedQuotes.length})` },
                  { key: 'booked', label: `Booked (${bookedQuotes.length})` }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setQuoteFilter(tab.key)}
                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${quoteFilter === tab.key ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-slate-700'}`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort quotes"
                className="md:ml-auto px-4 py-3 border border-slate-200 bg-white rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-600 outline-none focus:ring-1 focus:ring-slate-300 cursor-pointer w-fit"
              >
                <option value="updated">Sort: Recently updated</option>
                <option value="created-desc">Sort: Newest created</option>
                <option value="created-asc">Sort: Oldest created</option>
                <option value="amount-desc">Sort: Highest booked amount</option>
                <option value="name">Sort: Name A–Z</option>
              </select>
            </div>

            {/* ---- BULK ACTION BAR ---- */}
            {selectMode && (
              <div className="sticky top-4 z-40 mb-6 bg-slate-950 text-white rounded-2xl px-5 py-4 flex flex-wrap items-center gap-4 shadow-xl">
                <button onClick={toggleSelectAll} className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:text-white transition-colors">
                  <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${allVisibleSelected ? 'bg-[#C5A059] border-[#C5A059]' : 'border-slate-500'}`}>
                    {allVisibleSelected && <Check size={12}/>}
                  </span>
                  {allVisibleSelected ? 'Clear all' : 'Select all'}
                </button>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{selectedIds.length} selected</span>
                <div className="flex-1"/>
                {confirmBulk ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[11px] font-black text-rose-300">
                      Delete {selectedIds.length} quote{selectedIds.length === 1 ? '' : 's'} permanently?
                      {selectedBookedCount > 0 && ` ${selectedBookedCount} booked — they'll drop out of your totals.`}
                    </span>
                    <button onClick={handleBulkDelete} disabled={bulkDeleting} className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest disabled:opacity-50">
                      {bulkDeleting ? 'Deleting...' : 'Yes, delete'}
                    </button>
                    <button onClick={() => setConfirmBulk(false)} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase tracking-widest">Cancel</button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmBulk(true)}
                    disabled={selectedIds.length === 0}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Trash2 size={13}/> Delete selected
                  </button>
                )}
              </div>
            )}

            {fbError && <div className="mb-6 p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-700 text-xs font-black flex items-center gap-2"><AlertCircle size={14}/>{fbError}</div>}

            {filteredQuotes.length === 0 ? (
              <div className="text-center py-24 text-slate-400">
                <List size={40} className="mx-auto mb-4 opacity-30"/>
                <p className="text-sm font-black uppercase tracking-widest">
                  {searchTerm ? 'No quotes match your search' : quoteFilter === 'booked' ? 'No bookings yet' : 'No quotes yet'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredQuotes.map(quote => {
                  const status = getQuoteStatus(quote);
                  const isDeleting = deletingId === quote.id;
                  const isSelected = selectedIds.includes(quote.id);
                  const isBookingThis = bookingId === quote.id;
                  return (
                    <div
                      key={quote.id}
                      className={`bg-white rounded-[2rem] border p-6 flex flex-wrap md:flex-nowrap items-center gap-6 group hover:shadow-md transition-all ${isSelected ? 'border-[#C5A059] ring-1 ring-[#C5A059]/40' : quote.booked ? 'border-[#C5A059]/30' : 'border-slate-100'}`}
                    >
                      {selectMode && (
                        <button
                          onClick={() => toggleSelect(quote.id)}
                          aria-label={isSelected ? 'Deselect quote' : 'Select quote'}
                          className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all ${isSelected ? 'bg-[#C5A059] border-[#C5A059] text-white' : 'border-slate-300 hover:border-[#C5A059]'}`}
                        >
                          {isSelected && <Check size={14}/>}
                        </button>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-black text-slate-950 truncate">{quote.clientName || 'Untitled'}</h3>
                          <span className={`text-[9px] font-black px-2 py-1 rounded-lg uppercase tracking-widest ${status.className}`}>{status.label}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-400 font-black uppercase tracking-wider">
                          {quote.booked && (
                            <span className="text-[#C5A059]">Booked {formatMoney(quote.bookedAmount)}{quote.weddingDate ? ` · Wedding ${formatShortDate(quote.weddingDate)}` : ''}</span>
                          )}
                          <span>Created {formatShortDate(quote.createdAt)}</span>
                          <span><Eye size={10} className="inline mr-1"/>{quote.views || 0} views</span>
                          <span>Updated {getTimeAgo(quote.updatedAt)}</span>
                          {quote.lastViewedAt && <span>Last viewed {getTimeAgo(quote.lastViewedAt)}</span>}
                        </div>

                        {isBookingThis && (
                          <div className="mt-4 flex flex-wrap items-center gap-3 bg-[#fdfcf9] border border-[#C5A059]/20 rounded-2xl p-3">
                            <span className="text-[10px] font-black uppercase tracking-widest text-[#C5A059]">Booked for</span>
                            <div className="flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2">
                              <span className="text-sm font-black text-slate-400 mr-1">$</span>
                              <input
                                autoFocus
                                inputMode="decimal"
                                value={bookingAmount}
                                onChange={(e) => setBookingAmount(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') confirmBooking(quote); if (e.key === 'Escape') cancelBooking(); }}
                                placeholder="Final amount"
                                className="w-32 text-sm font-black text-slate-950 outline-none"
                              />
                            </div>
                            <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
                              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">Wedding</span>
                              <input
                                type="date"
                                value={bookingWeddingDate}
                                onChange={(e) => setBookingWeddingDate(e.target.value)}
                                className="text-sm font-bold text-slate-950 outline-none"
                              />
                            </label>
                            <button onClick={() => confirmBooking(quote)} className="px-4 py-2 rounded-xl bg-[#C5A059] hover:bg-[#b8934d] text-white text-[10px] font-black uppercase tracking-widest">
                              {quote.booked ? 'Update' : 'Mark booked'}
                            </button>
                            {quote.booked && (
                              <button onClick={() => unmarkBooked(quote.id)} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-500 text-slate-500 text-[10px] font-black uppercase tracking-widest">Unbook</button>
                            )}
                            <button onClick={cancelBooking} className="px-3 py-2 text-slate-400 hover:text-slate-700 text-[10px] font-black uppercase tracking-widest">Cancel</button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => (isBookingThis ? cancelBooking() : startBooking(quote))}
                          title={quote.booked ? 'Edit booking' : 'Mark as booked'}
                          className={`p-2 rounded-xl transition-all ${quote.booked ? 'bg-[#C5A059] text-white hover:bg-[#b8934d]' : 'bg-slate-50 text-slate-400 hover:bg-[#C5A059]/10 hover:text-[#C5A059]'}`}
                        >
                          <CheckCircle size={14}/>
                        </button>
                        <button
                          onClick={() => toggleQuoteActive(quote.id, quote.isActive !== false)}
                          title={quote.isActive === false ? 'Activate' : 'Deactivate'}
                          className={`p-2 rounded-xl transition-all ${quote.isActive === false ? 'bg-slate-100 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600' : 'bg-emerald-50 text-emerald-600 hover:bg-rose-50 hover:text-rose-500'}`}
                        >
                          <Power size={14}/>
                        </button>
                        <button
                          onClick={() => resetExpiry(quote.id)}
                          title="Reset expiry to today"
                          className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-amber-50 hover:text-amber-600 transition-all"
                        >
                          <RefreshCw size={14}/>
                        </button>
                        <button onClick={() => handleDuplicate(quote)} title="Duplicate" className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-slate-100 transition-all"><Copy size={14}/></button>
                        <button onClick={() => { setProposalData(quote); setCurrentQuoteId(quote.id); setView('editor'); window.location.hash = `#/quote/${quote.id}`; }} title="Edit" className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-slate-100 transition-all"><Edit3 size={14}/></button>
                        <button onClick={() => { window.open(`${window.location.origin}${window.location.pathname}#/quote/${quote.id}`, '_blank'); }} title="Preview" className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-slate-100 transition-all"><Eye size={14}/></button>
                        <button
                          onClick={() => {
                            const url = `${window.location.origin}${window.location.pathname}#/quote/${quote.id}`;
                            navigator.clipboard.writeText(url);
                            setCopyFeedback(true);
                            setTimeout(() => setCopyFeedback(false), 2000);
                          }}
                          title="Copy link"
                          className="p-2 rounded-xl bg-slate-50 text-slate-400 hover:bg-blue-50 hover:text-blue-500 transition-all"
                        >
                          <Share2 size={14}/>
                        </button>
                        {isDeleting ? (
                          <div className="flex items-center gap-1">
                            <button onClick={() => handleDelete(quote.id)} className="px-3 py-2 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase">Confirm</button>
                            <button onClick={() => setDeletingId(null)} className="px-3 py-2 rounded-xl bg-slate-100 text-slate-500 text-[10px] font-black uppercase">Cancel</button>
                          </div>
                        ) : (
                          <button onClick={() => setDeletingId(quote.id)} title="Delete" className="p-2 rounded-xl bg-slate-50 text-slate-300 hover:bg-rose-50 hover:text-rose-400 transition-all"><Trash2 size={14}/></button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---- BOOKINGS REPORT ---- */}
      {view === 'report' && isAdmin && (
        <div className="min-h-screen bg-slate-50 p-8">
          <div className="max-w-5xl mx-auto">
            <div className="flex flex-wrap items-end justify-between gap-6 mb-10">
              <div>
                <h1 className="text-4xl font-serif italic text-slate-950 font-black">Bookings Report</h1>
                <p className="text-[10px] font-black text-slate-400 tracking-[0.4em] uppercase mt-2">Revenue by year</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-2xl p-1">
                  {[
                    { key: 'wedding', label: 'By wedding date' },
                    { key: 'booked', label: 'By booked date' }
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => { setReportGroupBy(opt.key); setReportYear('all'); }}
                      className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${reportGroupBy === opt.key ? 'bg-slate-950 text-white' : 'text-slate-400 hover:text-slate-700'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={downloadReportCsv}
                  disabled={reportRows.length === 0}
                  className="flex items-center gap-2 bg-slate-950 text-white px-5 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-[#C5A059] transition-all disabled:opacity-30"
                >
                  <ExternalLink size={14}/> CSV
                </button>
              </div>
            </div>

            {fbError && <div className="mb-6 p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-700 text-xs font-black flex items-center gap-2"><AlertCircle size={14}/>{fbError}</div>}

            {/* Year tiles */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <button
                onClick={() => setReportYear('all')}
                className={`text-left rounded-[1.75rem] p-6 border transition-all ${reportYear === 'all' ? 'bg-slate-950 border-slate-950 text-white' : 'bg-white border-slate-100 hover:border-slate-300'}`}
              >
                <p className={`text-[9px] font-black uppercase tracking-[0.3em] mb-3 ${reportYear === 'all' ? 'text-[#C5A059]' : 'text-slate-400'}`}>All years</p>
                <p className={`text-3xl font-serif italic font-black leading-none ${reportYear === 'all' ? 'text-white' : 'text-slate-950'}`}>{formatMoney(bookedRevenue)}</p>
                <p className={`text-[9px] font-black uppercase tracking-widest mt-2 ${reportYear === 'all' ? 'text-slate-400' : 'text-slate-300'}`}>{bookedQuotes.length} booking{bookedQuotes.length === 1 ? '' : 's'}</p>
              </button>
              {reportYearSummary.map((y) => {
                const active = reportYear === y.year;
                return (
                  <button
                    key={y.year}
                    onClick={() => setReportYear(y.year)}
                    className={`text-left rounded-[1.75rem] p-6 border transition-all ${active ? 'bg-slate-950 border-slate-950 text-white' : y.year === 'none' ? 'bg-amber-50 border-amber-100 hover:border-amber-300' : 'bg-white border-slate-100 hover:border-slate-300'}`}
                  >
                    <p className={`text-[9px] font-black uppercase tracking-[0.3em] mb-3 ${active ? 'text-[#C5A059]' : y.year === 'none' ? 'text-amber-700' : 'text-slate-400'}`}>
                      {y.year === 'none' ? (reportGroupBy === 'wedding' ? 'No wedding date' : 'No booked date') : y.year}
                    </p>
                    <p className={`text-3xl font-serif italic font-black leading-none ${active ? 'text-white' : 'text-slate-950'}`}>{formatMoney(y.total)}</p>
                    <p className={`text-[9px] font-black uppercase tracking-widest mt-2 ${active ? 'text-slate-400' : 'text-slate-300'}`}>{y.count} booking{y.count === 1 ? '' : 's'}</p>
                  </button>
                );
              })}
            </div>

            {reportGroupBy === 'wedding' && reportYearSummary.some((y) => y.year === 'none') && reportYear !== 'none' && (
              <div className="mb-8 p-4 bg-amber-50 border border-amber-100 rounded-2xl text-amber-800 text-xs font-bold flex items-start gap-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5"/>
                {reportYearSummary.find((y) => y.year === 'none').count} booking(s) have no wedding date yet, so they can't go under a year. Open "No wedding date" and fill them in.
              </div>
            )}

            {/* Month breakdown for a single year */}
            {reportMonths.length > 0 && (
              <div className="bg-white rounded-[2rem] border border-slate-100 p-6 mb-8">
                <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400 mb-4">{reportYear} by month · {reportGroupBy === 'wedding' ? 'wedding date' : 'booked date'}</p>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
                  {reportMonths.map((m) => (
                    <div key={m.month} className={`rounded-2xl p-3 ${m.count ? 'bg-[#fdfcf9] border border-[#C5A059]/20' : 'bg-slate-50'}`}>
                      <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{new Date(2000, m.month, 1).toLocaleString([], { month: 'short' })}</p>
                      <p className={`text-sm font-black mt-1 ${m.count ? 'text-slate-950' : 'text-slate-300'}`}>{m.count ? formatMoney(m.total) : '—'}</p>
                      {m.count > 0 && <p className="text-[9px] font-black text-[#C5A059] mt-0.5">{m.count} booking{m.count === 1 ? '' : 's'}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Editable table */}
            {reportRows.length === 0 ? (
              <div className="text-center py-24 text-slate-400">
                <List size={40} className="mx-auto mb-4 opacity-30"/>
                <p className="text-sm font-black uppercase tracking-widest">No bookings here yet</p>
              </div>
            ) : (
              <div className="bg-white rounded-[2rem] border border-slate-100 overflow-hidden">
                <div className="hidden md:grid grid-cols-[1fr_160px_160px_150px] gap-4 px-6 py-4 border-b border-slate-100 text-[9px] font-black uppercase tracking-[0.3em] text-slate-400">
                  <span>Client</span><span>Wedding date</span><span>Booked on</span><span className="text-right">Amount</span>
                </div>
                {reportRows.map((q) => {
                  const saving = (field) => reportSaving === `${q.id}:${field}`;
                  const blurOnEnter = (e) => { if (e.key === 'Enter') e.currentTarget.blur(); };
                  return (
                    <div key={q.id} className="grid grid-cols-1 md:grid-cols-[1fr_160px_160px_150px] gap-3 md:gap-4 px-6 py-4 border-b border-slate-50 last:border-b-0 items-center">
                      <div className="min-w-0">
                        <p className="font-black text-slate-950 truncate">{q.clientName || 'Untitled'}</p>
                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-300 mt-1">Created {formatShortDate(q.createdAt)}</p>
                      </div>
                      <label className="flex md:block items-center gap-3">
                        <span className="md:hidden text-[9px] font-black uppercase tracking-widest text-slate-400 w-24">Wedding</span>
                        <input
                          key={`${q.id}-w-${q.weddingDate || ''}`}
                          type="date"
                          defaultValue={q.weddingDate || ''}
                          onBlur={(e) => updateBookingField(q, 'weddingDate', e.target.value)}
                          onKeyDown={blurOnEnter}
                          className={`w-full border rounded-xl px-3 py-2 text-sm font-bold outline-none focus:ring-1 focus:ring-[#C5A059] ${q.weddingDate ? 'border-slate-200 text-slate-950' : 'border-amber-200 bg-amber-50/50 text-slate-500'} ${saving('weddingDate') ? 'opacity-50' : ''}`}
                        />
                      </label>
                      <label className="flex md:block items-center gap-3">
                        <span className="md:hidden text-[9px] font-black uppercase tracking-widest text-slate-400 w-24">Booked on</span>
                        <input
                          key={`${q.id}-b-${q.bookedAt || ''}`}
                          type="date"
                          defaultValue={toInputDate(q.bookedAt)}
                          onBlur={(e) => updateBookingField(q, 'bookedAt', e.target.value)}
                          onKeyDown={blurOnEnter}
                          className={`w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-950 outline-none focus:ring-1 focus:ring-[#C5A059] ${saving('bookedAt') ? 'opacity-50' : ''}`}
                        />
                      </label>
                      <label className="flex md:block items-center gap-3">
                        <span className="md:hidden text-[9px] font-black uppercase tracking-widest text-slate-400 w-24">Amount</span>
                        <div className={`flex items-center border border-slate-200 rounded-xl px-3 py-2 focus-within:ring-1 focus-within:ring-[#C5A059] w-full ${saving('bookedAmount') ? 'opacity-50' : ''}`}>
                          <span className="text-sm font-black text-slate-400 mr-1">$</span>
                          <input
                            key={`${q.id}-a-${q.bookedAmount ?? ''}`}
                            inputMode="decimal"
                            defaultValue={q.bookedAmount ?? ''}
                            onBlur={(e) => updateBookingField(q, 'bookedAmount', e.target.value)}
                            onKeyDown={blurOnEnter}
                            className="w-full text-right text-sm font-black text-slate-950 outline-none"
                          />
                        </div>
                      </label>
                    </div>
                  );
                })}
                <div className="grid grid-cols-[1fr_auto] gap-4 px-6 py-5 bg-slate-950 text-white items-center">
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[#C5A059]">
                    Total · {reportYear === 'all' ? 'All years' : reportYear === 'none' ? 'No date' : reportYear} · {reportRows.length} booking{reportRows.length === 1 ? '' : 's'}
                  </span>
                  <span className="text-2xl font-serif italic font-black">{formatMoney(reportTotal)}</span>
                </div>
              </div>
            )}
            <p className="text-[10px] font-bold text-slate-400 mt-4">Changes save automatically when you click out of a field (or press Enter).</p>
          </div>
        </div>
      )}

      {/* ---- EDITOR ---- */}
      {view === 'editor' && isAdmin && (
        <div className="max-w-4xl mx-auto p-8 space-y-10">
          <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 space-y-6">
            <h2 className="text-2xl font-serif italic font-black text-slate-950 mb-2">Client & Proposal</h2>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Client Name</label>
              <input value={proposalData.clientName} onChange={e => updateField('clientName', e.target.value)} className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300"/>
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Greeting Name</label>
              <input
                value={proposalData.greetingName || ''}
                onChange={e => updateField('greetingName', e.target.value)}
                placeholder={deriveGreetingName(proposalData.clientName) || 'e.g. Ayesha & Imran'}
                className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300"
              />
              <p className="text-[10px] text-slate-400 mt-2">Shown as "Hi {(proposalData.greetingName || deriveGreetingName(proposalData.clientName)) || '…'}!" Leave empty to use the client name.</p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Personal Note <span className="normal-case tracking-normal font-bold">(A Note From Waqar)</span></label>
                {proposalData.visionStatement !== DEFAULT_PERSONAL_NOTE && (
                  <button onClick={() => updateField('visionStatement', DEFAULT_PERSONAL_NOTE)} className="text-[10px] font-black uppercase tracking-widest text-[#C5A059] hover:text-slate-950 transition-colors">Use default note</button>
                )}
              </div>
              <textarea rows={6} value={proposalData.visionStatement} onChange={e => updateField('visionStatement', e.target.value)} className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300 resize-none"/>
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Hero Image URL</label>
              <input value={proposalData.heroImage} onChange={e => updateField('heroImage', e.target.value)} className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300"/>
              <p className="text-[10px] text-slate-400 mt-2">Shown while the background reel loads, and on phones in data-saver mode.</p>
            </div>
            <div className="flex items-center gap-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Background Reel Video</label>
              <button onClick={() => updateField('showHeroVideo', proposalData.showHeroVideo === false)} className={`w-12 h-6 rounded-full transition-all relative ${proposalData.showHeroVideo !== false ? 'bg-[#C5A059]' : 'bg-slate-200'}`}>
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${proposalData.showHeroVideo !== false ? 'left-7' : 'left-1'}`}/>
              </button>
            </div>
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Loom Video URL</label>
              <input value={proposalData.loomUrl} onChange={e => updateField('loomUrl', e.target.value)} placeholder="https://www.loom.com/share/..." className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300"/>
            </div>
            <div className="flex items-center gap-4">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Show Video Invite</label>
              <button onClick={() => updateField('showVideoInvite', !proposalData.showVideoInvite)} className={`w-12 h-6 rounded-full transition-all relative ${proposalData.showVideoInvite ? 'bg-[#C5A059]' : 'bg-slate-200'}`}>
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-all ${proposalData.showVideoInvite ? 'left-7' : 'left-1'}`}/>
              </button>
            </div>
            {proposalData.showVideoInvite && (
              <div>
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 block mb-2">Video Invite Text</label>
                <input value={proposalData.videoInviteText} onChange={e => updateField('videoInviteText', e.target.value)} className="w-full border border-slate-200 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-1 focus:ring-slate-300"/>
              </div>
            )}
          </div>

          {/* Days Editor */}
          <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-serif italic font-black text-slate-950">Coverage Days</h2>
              <button onClick={addDay} className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#C5A059] hover:text-slate-950 transition-colors"><Plus size={14}/> Add Day</button>
            </div>
            {proposalData.days.map(day => (
              <div key={day.id} className="border border-slate-100 rounded-2xl p-6 space-y-3">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Label</label>
                    <input value={day.label} onChange={e => updateDay(day.id, 'label', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Date</label>
                    <input value={day.date} onChange={e => updateDay(day.id, 'date', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Description</label>
                    <input value={day.desc} onChange={e => updateDay(day.id, 'desc', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400">Highlight</label>
                  <button onClick={() => updateDay(day.id, 'highlight', !day.highlight)} className={`w-10 h-5 rounded-full transition-all relative ${day.highlight ? 'bg-[#C5A059]' : 'bg-slate-200'}`}>
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${day.highlight ? 'left-5' : 'left-0.5'}`}/>
                  </button>
                  <button onClick={() => removeDay(day.id)} className="ml-auto text-slate-300 hover:text-rose-400 transition-colors"><Trash2 size={14}/></button>
                </div>
              </div>
            ))}
          </div>

          {/* Packages Editor */}
          <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-serif italic font-black text-slate-950">Packages</h2>
              <button onClick={() => setProposalData(prev => ({ ...prev, packages: [...prev.packages, { id: Date.now(), name: "Custom", price: "$0", description: "Describe this package.", deliveryTimeline: "", isVisible: true, isHighlighted: false, features: ["Feature one", "Feature two"] }]}))} className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#C5A059] hover:text-slate-950 transition-colors"><Plus size={14}/> Add Package</button>
            </div>
            {proposalData.packages.map(pkg => (
              <div key={pkg.id} className="border border-slate-100 rounded-2xl p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Name</label>
                    <input value={pkg.name} onChange={e => updatePackage(pkg.id, 'name', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Price</label>
                    <input value={pkg.price} onChange={e => updatePackage(pkg.id, 'price', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Delivery Timeline</label>
                  <input value={pkg.deliveryTimeline || ''} onChange={e => updatePackage(pkg.id, 'deliveryTimeline', e.target.value)} placeholder="e.g. 3–6 Months" className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Description</label>
                  <textarea rows={2} value={pkg.description} onChange={e => updatePackage(pkg.id, 'description', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none resize-none"/>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-2">Features (one per line)</label>
                  <textarea rows={6} value={pkg.features.join('\n')} onChange={e => updatePackageFeatures(pkg.id, e.target.value.split('\n'))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none resize-none font-mono"/>
                </div>
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-3">
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400">Highlighted</label>
                    <button onClick={() => updatePackage(pkg.id, 'isHighlighted', !pkg.isHighlighted)} className={`w-10 h-5 rounded-full transition-all relative ${pkg.isHighlighted ? 'bg-[#C5A059]' : 'bg-slate-200'}`}>
                      <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${pkg.isHighlighted ? 'left-5' : 'left-0.5'}`}/>
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400">Visible</label>
                    <button onClick={() => updatePackage(pkg.id, 'isVisible', !pkg.isVisible)} className={`w-10 h-5 rounded-full transition-all relative ${pkg.isVisible ? 'bg-[#C5A059]' : 'bg-slate-200'}`}>
                      <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${pkg.isVisible ? 'left-5' : 'left-0.5'}`}/>
                    </button>
                  </div>
                  <button onClick={() => setProposalData(prev => ({ ...prev, packages: prev.packages.filter(p => p.id !== pkg.id)}))} className="ml-auto text-slate-300 hover:text-rose-400 transition-colors flex items-center gap-1 text-[10px] font-black uppercase tracking-widest"><Trash2 size={14}/> Remove</button>
                </div>
              </div>
            ))}
          </div>

          {/* Reviews Editor */}
          <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-serif italic font-black text-slate-950">Reviews</h2>
              <button onClick={() => setProposalData(prev => ({ ...prev, reviews: [...prev.reviews, { id: Date.now(), author: "Client Name", wedding: "Wedding", couplePhoto: "", text: "Review text here." }]}))} className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#C5A059] hover:text-slate-950 transition-colors"><Plus size={14}/> Add Review</button>
            </div>
            {proposalData.reviews.map(review => (
              <div key={review.id} className="border border-slate-100 rounded-2xl p-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Author</label>
                    <input value={review.author} onChange={e => updateReview(review.id, 'author', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Wedding / Event Label</label>
                    <input value={review.wedding || ''} onChange={e => updateReview(review.id, 'wedding', e.target.value)} placeholder="e.g. South Asian Wedding 2024" className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Couple Photo URL (optional)</label>
                  <input value={review.couplePhoto || ''} onChange={e => updateReview(review.id, 'couplePhoto', e.target.value)} placeholder="https://..." className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Review Text</label>
                  <textarea rows={3} value={review.text} onChange={e => updateReview(review.id, 'text', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none resize-none"/>
                </div>
                <button onClick={() => setProposalData(prev => ({ ...prev, reviews: prev.reviews.filter(r => r.id !== review.id)}))} className="text-slate-300 hover:text-rose-400 transition-colors"><Trash2 size={14}/></button>
              </div>
            ))}
          </div>

          {/* Work Links Editor */}
          <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-serif italic font-black text-slate-950">Work Links</h2>
              <button onClick={() => setProposalData(prev => ({ ...prev, workLinks: [...prev.workLinks, { id: Date.now(), title: "New Link", url: "", note: "" }]}))} className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#C5A059] hover:text-slate-950 transition-colors"><Plus size={14}/> Add Link</button>
            </div>
            {proposalData.workLinks.map(link => (
              <div key={link.id} className="border border-slate-100 rounded-2xl p-6 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Title</label>
                    <input value={link.title} onChange={e => updateWorkLink(link.id, 'title', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Note / Badge</label>
                    <input value={link.note || ''} onChange={e => updateWorkLink(link.id, 'note', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                  </div>
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">URL</label>
                  <input value={link.url} onChange={e => updateWorkLink(link.id, 'url', e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm outline-none"/>
                </div>
                <button onClick={() => setProposalData(prev => ({ ...prev, workLinks: prev.workLinks.filter(l => l.id !== link.id)}))} className="text-slate-300 hover:text-rose-400 transition-colors"><Trash2 size={14}/></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---- PREVIEW / CLIENT VIEW ---- */}
      {view === 'preview' && (
        <div className="bg-[#fdfdfc]">

          {/* Expired / Not Found banners */}
          {notFound && (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6">
              <div className="text-center max-w-md">
                <XCircle size={48} className="mx-auto mb-6 text-slate-300"/>
                <h2 className="text-3xl font-serif italic font-black text-slate-950 mb-4">Proposal Not Found</h2>
                <p className="text-slate-500 text-sm">This proposal link is no longer available or may have been deactivated.</p>
              </div>
            </div>
          )}

          {isExpired && !notFound && (
            <div className="bg-amber-50 border-b border-amber-100 px-6 py-4 text-center">
              <p className="text-amber-700 text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2">
                <AlertCircle size={14}/> This proposal has expired. Please contact us for an updated quote.
              </p>
            </div>
          )}

          {!notFound && (
            <div>
              {/* INTRO TITLE SEQUENCE */}
              {introPlaying && (
                <CinematicIntro
                  key={`${introStyle}-${introKey}`}
                  variant={introStyle}
                  clientName={proposalData.clientName}
                  onReveal={() => setHeroRevealed(true)}
                  onDone={finishIntro}
                />
              )}

              {/* HERO */}
              <div className={`relative min-h-screen flex flex-col items-center justify-center overflow-hidden ${heroRevealed ? 'hero-show' : ''}`}>
                <HeroMedia
                  image={proposalData.heroImage}
                  useVideo={proposalData.showHeroVideo !== false && !prefersReducedMotion() && !prefersSaveData()}
                />
                <div className="relative z-10 text-center px-8 max-w-4xl mx-auto">
                  <img src={LOGO_URL} alt="Spark Studios" className="hero-line h-16 mx-auto mb-16" style={{mixBlendMode: 'screen'}}/>
                  <p className="hero-line hero-line-2 text-[10px] font-black text-white/60 tracking-[0.6em] uppercase mb-8">A Bespoke Proposal For</p>
                  <h1 className="hero-line hero-line-3 text-6xl md:text-8xl font-serif italic text-white font-semibold leading-none mb-16">{proposalData.clientName}</h1>
                </div>
                <div className="hero-line hero-line-4 absolute bottom-10 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-4 no-print">
                  <span className="text-[9px] font-black text-white/50 tracking-[0.5em] uppercase">Scroll</span>
                  <div className="scroll-cue"/>
                </div>
              </div>

              {/* STAGING ONLY: compare intro styles */}
              {IS_STAGING && (
                <div className="no-print fixed bottom-4 left-4 z-[150] flex items-center gap-1 bg-black/80 backdrop-blur text-white rounded-2xl p-1 shadow-2xl">
                  <span className="px-3 text-[9px] font-black uppercase tracking-widest text-amber-300">Intro</span>
                  {[
                    { key: 'letterbox', label: 'Letterbox' },
                    { key: 'fade', label: 'Fade' },
                    { key: 'off', label: 'Off' }
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setIntroStyle(opt.key)}
                      className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${introStyle === opt.key ? 'bg-[#C5A059] text-white' : 'text-white/60 hover:text-white'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <button
                    onClick={() => setIntroKey((k) => k + 1)}
                    className="px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest text-white/60 hover:text-white border-l border-white/10"
                  >
                    Replay
                  </button>
                </div>
              )}

              {/* LOOM VIDEO */}
              {proposalData.loomUrl && (
                <section className="bg-slate-950 py-24 md:py-32 px-8">
                  <Reveal><div className="max-w-4xl mx-auto text-center">
                    <p className="text-[10px] font-black text-slate-500 tracking-[0.5em] uppercase mb-6">Personal Message</p>
                    <h2 className="text-4xl md:text-5xl font-serif italic text-white font-black mb-12">{proposalData.videoInviteText || "A Message For You"}</h2>
                    <div className="relative rounded-[2rem] overflow-hidden shadow-2xl bg-black aspect-video">
                      {!videoStarted ? (
                        <div className="absolute inset-0 flex items-center justify-center cursor-pointer group" onClick={() => setVideoStarted(true)}>
                          <img src={proposalData.heroImage} alt="" className="absolute inset-0 w-full h-full object-cover opacity-30"/>
                          <div className="relative z-10 w-20 h-20 bg-white rounded-full flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                            <Play size={28} className="text-slate-950 ml-1" fill="currentColor"/>
                          </div>
                        </div>
                      ) : (
                        <iframe
                          title="Personal message from Waqar"
                          src={proposalData.loomUrl.replace('share', 'embed') + '?autoplay=1&hide_owner=true&hide_share=true&hide_title=true&hideEmbedTopBar=true'}
                          className="w-full h-full"
                          frameBorder="0"
                          allowFullScreen
                        />
                      )}
                    </div>
                  </div></Reveal>
                </section>
              )}

              {/* A NOTE FROM WAQAR */}
              <section className="max-w-3xl mx-auto py-24 md:py-32 px-8 text-center">
                <Reveal><p className="text-[10px] font-black text-[#C5A059] tracking-[0.5em] uppercase mb-10">A Note From Waqar</p></Reveal>
                <Reveal delay={120}>
                  <h2 className="text-4xl md:text-6xl font-serif italic text-slate-950 font-semibold leading-tight mb-10">
                    Hi {(proposalData.greetingName || deriveGreetingName(proposalData.clientName)) || 'there'}!
                  </h2>
                </Reveal>
                <Reveal delay={240}>
                  <p className="text-xl md:text-2xl font-serif text-slate-700 leading-[1.75] font-medium whitespace-pre-line">{proposalData.visionStatement}</p>
                </Reveal>
                <Reveal delay={360}>
                  <div className="mt-14 flex flex-col items-center">
                    <img
                      src={WAQAR_PHOTO}
                      alt="Waqar"
                      className="w-16 h-16 rounded-full object-cover object-top border-2 border-[#C5A059]/40 shadow-lg mb-4"
                      onError={(e) => { e.target.style.display = 'none'; }}
                    />
                    <p className="text-4xl font-serif italic text-[#C5A059] font-semibold leading-none">Waqar</p>
                    <p className="text-[9px] font-black uppercase tracking-[0.4em] text-slate-400 mt-3">Founder &amp; Cinematographer · The Spark Studios</p>
                    <button
                      onClick={() => openWhatsApp(`Hi Waqar! We'd love to book a quick 15-minute call about our quote (${proposalData.clientName}).`)}
                      className="no-print mt-10 inline-flex items-center gap-3 px-8 py-4 rounded-full border border-[#C5A059] text-[#C5A059] hover:bg-[#C5A059] hover:text-white text-[10px] font-black uppercase tracking-[0.4em] transition-all"
                    >
                      Book a 15-min call <MessageCircle size={16}/>
                    </button>
                  </div>
                </Reveal>
              </section>

              {/* COVERAGE DAYS */}
              <section className="bg-slate-950 py-24 md:py-32 px-8">
                <div className="max-w-6xl mx-auto">
                  <Reveal><div className="text-center mb-16 md:mb-24">
                    <h2 className="text-4xl md:text-6xl font-serif italic text-white font-black leading-none mb-8">Coverage Plan</h2>
                    <p className="text-[11px] font-black text-slate-500 tracking-[0.5em] uppercase">Your Days, Our Commitment</p>
                  </div></Reveal>
                  <div className={`grid gap-6 ${proposalData.days.length <= 2 ? 'md:grid-cols-2' : proposalData.days.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4'}`}>
                    {proposalData.days.map((day, dayIdx) => (
                      <Reveal key={day.id} delay={dayIdx * 120} className="h-full"><div key={day.id} className={`relative h-full p-10 rounded-[2.5rem] border transition-all ${day.highlight ? 'bg-[#C5A059] border-[#C5A059] shadow-2xl shadow-[#C5A059]/30 scale-105' : 'bg-white/5 border-white/10 hover:bg-white/10'}`}>
                        {day.highlight && <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white text-[#C5A059] text-[9px] font-black px-4 py-1.5 rounded-full uppercase tracking-widest">Main Day</div>}
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-8 ${day.highlight ? 'bg-white/20 text-white' : 'bg-white/10 text-[#C5A059]'}`}>
                          {IconMap[day.icon] || <Clock size={18}/>}
                        </div>
                        <p className={`text-[10px] font-black uppercase tracking-[0.3em] mb-3 ${day.highlight ? 'text-white/70' : 'text-slate-500'}`}>{day.date}</p>
                        <h3 className={`text-3xl font-serif italic font-black mb-4 leading-none ${day.highlight ? 'text-white' : 'text-white'}`}>{day.label}</h3>
                        <p className={`text-sm font-medium ${day.highlight ? 'text-white/80' : 'text-slate-400'}`}>{day.desc}</p>
                      </div></Reveal>
                    ))}
                  </div>
                </div>
              </section>

              {/* PACKAGES */}
              <section className="w-full py-24 md:py-32 px-8">
                <div className="max-w-7xl mx-auto">
                <Reveal><div className="text-center mb-16 md:mb-24">
                  <h2 className="text-4xl md:text-6xl font-serif italic font-black text-slate-950 leading-none mb-8">Your Collection</h2>
                  <p className="text-[11px] font-black text-slate-400 tracking-[0.5em] uppercase">Curated For You</p>
                </div></Reveal>
                <div className={`grid gap-8 ${
                  proposalData.packages.filter(p => p.isVisible).length === 1 ? 'max-w-xl mx-auto grid-cols-1' :
                  proposalData.packages.filter(p => p.isVisible).length === 2 ? 'grid-cols-1 md:grid-cols-2 max-w-4xl mx-auto' :
                  proposalData.packages.filter(p => p.isVisible).length >= 4 ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' :
                  'grid-cols-1 md:grid-cols-3'
                }`}>
                  {proposalData.packages.filter(p => p.isVisible).map((item, pkgIdx) => (
                    <Reveal key={item.id} delay={pkgIdx * 140} className="h-full"><div key={item.id} className={`relative h-full flex flex-col rounded-[3rem] border overflow-hidden transition-all ${item.isHighlighted ? 'bg-slate-950 border-[#C5A059]/30 package-card-featured' : 'bg-white border-slate-100 hover:shadow-xl'}`}>
                      {item.isHighlighted && (
                        <div className="bg-[#C5A059] text-white text-[9px] font-black tracking-[0.4em] uppercase py-3 text-center">Most Popular</div>
                      )}
                      <div className="p-10 md:p-14 flex flex-col flex-1">
                        <div className="mb-10">
                          <p className={`text-[10px] font-black uppercase tracking-[0.4em] mb-4 ${item.isHighlighted ? 'text-[#C5A059]' : 'text-slate-400'}`}>The</p>
                          <h3 className={`text-5xl font-serif italic font-black leading-none mb-2 ${item.isHighlighted ? 'text-white' : 'text-slate-950'}`}>{item.name}</h3>
                          <p className={`text-[10px] font-black uppercase tracking-[0.3em] ${item.isHighlighted ? 'text-[#C5A059]' : 'text-slate-300'}`}>Story</p>
                        </div>
                        <div className="mb-10">
                          <span className={`text-5xl md:text-6xl font-black ${item.isHighlighted ? 'text-white' : 'text-slate-950'}`}>{item.price}</span>
                        </div>

                        {/* Delivery Timeline Badge */}
                        {item.deliveryTimeline && (
                          <div className={`flex items-center gap-2 mb-8 px-4 py-3 rounded-2xl w-fit ${item.isHighlighted ? 'bg-white/10 text-white/80' : 'bg-[#C5A059]/8 text-[#C5A059]'}`}>
                            <Clock size={13} className={item.isHighlighted ? 'text-[#C5A059]' : 'text-[#C5A059]'}/>
                            <span className="text-[10px] font-black uppercase tracking-[0.3em]">Delivery: {item.deliveryTimeline}</span>
                          </div>
                        )}

                        <p className={`text-sm leading-relaxed mb-10 font-medium ${item.isHighlighted ? 'text-slate-400' : 'text-slate-500'}`}>{item.description}</p>
                        <div className="space-y-4 flex-1 mb-10">
                          {item.features.filter(f => f.trim()).map((feature, i) => (
                            <div key={i} className="flex items-start gap-4">
                              <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${item.isHighlighted ? 'bg-[#C5A059]/20' : 'bg-slate-50'}`}>
                                <Check size={11} className="text-[#C5A059]"/>
                              </div>
                              <p className={`text-[13px] leading-relaxed font-medium ${item.isHighlighted ? 'text-slate-300' : 'text-slate-600'}`}>{feature}</p>
                            </div>
                          ))}
                        </div>
                        <button onClick={() => openWhatsApp(`Hi Waqar! I'd like to book the ${item.name} Story.`)} className="w-full py-8 rounded-[2.5rem] font-black text-[11px] tracking-[0.5em] uppercase shadow-xl bg-[#121212] text-white hover:bg-[#C5A059] transition-all">Inquire Selection <MessageCircle size={20} className="inline-block ml-2" /></button>
                      </div>
                    </div></Reveal>
                  ))}
                </div>
                </div>
              </section>

              {/* ADD-ONS */}
              <section className="max-w-5xl mx-auto pb-16 md:pb-24 px-8">
                <Reveal><div className="border border-[#C5A059]/20 rounded-[3rem] p-10 md:p-14 bg-[#fdfcf9]">
                  <div className="mb-10">
                    <p className="text-[10px] font-black text-[#C5A059] tracking-[0.5em] uppercase mb-3">Optional Enhancements</p>
                    <h3 className="text-3xl md:text-4xl font-serif italic text-slate-950 leading-none">Enhance Your Story</h3>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                    {[
                      { label: "Livestreaming", detail: "$150 / hr", note: "3 hour minimum" },
                      { label: "Live Projector Feed", detail: "$75 / hr", note: "Display the celebration in real time" },
                      { label: "Wedding Album", detail: "Starting from $500", note: "Heirloom-quality print collection" },
                      { label: "Extended Pre-Event Shoot", detail: "Inquire", note: "Full 2-hr photo & video session with lead crew prior to your event day" },
                    ].map((addon, i) => (
                      <div key={i} className="flex items-start justify-between gap-4 bg-white border border-slate-100 rounded-2xl px-6 py-5">
                        <div>
                          <p className="font-black text-[13px] text-slate-900 mb-1">{addon.label}</p>
                          <p className="text-[11px] text-slate-400 font-medium leading-relaxed">{addon.note}</p>
                        </div>
                        <span className="text-[#C5A059] font-black text-[12px] tracking-wide shrink-0 text-right">{addon.detail}</span>
                      </div>
                    ))}
                  </div>
                </div></Reveal>
              </section>

              {/* THE PROCESS */}
              <section className="max-w-6xl mx-auto py-24 md:py-32 px-8">
                <Reveal><div className="text-center mb-16 md:mb-24">
                  <h2 className="text-4xl md:text-6xl font-light mb-8 leading-none italic font-serif">The Process</h2>
                  <p className="text-[11px] font-black text-slate-400 tracking-[0.5em] uppercase">A Sequence of Excellence</p>
                </div></Reveal>
                <div className="grid md:grid-cols-3 gap-16 relative">
                  {[
                    { step: "01", title: "Vision Call", desc: "A creative session to align on the artistic direction and schedule flow.", icon: <MessageCircle /> },
                    { step: "02", title: "Confirmation", desc: "A 30% retainer and signed agreement secure your specific block in our calendar.", icon: <Award /> },
                    { step: "03", title: "Final Design", desc: "Timeline refinements and reference reviews 30 days prior to refine timeline specifics.", icon: <Map /> }
                  ].map((item, idx) => (
                    <Reveal key={idx} delay={idx * 160}><div key={idx} className="relative z-10 text-center flex flex-col items-center group">
                      <div className="w-24 h-24 bg-white border border-slate-100 rounded-full flex items-center justify-center mb-8 shadow-xl text-[#C5A059] group-hover:bg-[#C5A059] group-hover:text-white transition-all duration-500 font-black">{item.icon}</div>
                      <span className="text-[10px] font-black text-[#C5A059] mb-4 uppercase tracking-[0.4em] font-black">{item.step}</span>
                      <h4 className="text-4xl font-serif italic mb-6 text-slate-950 font-black">{item.title}</h4>
                      <p className="text-xl leading-relaxed text-slate-500 font-medium px-4">{item.desc}</p>
                    </div></Reveal>
                  ))}
                </div>
              </section>

              {/* ---- ABOUT WAQAR ---- */}
              <section className="bg-slate-950 py-24 md:py-32 px-8 overflow-hidden">
                <div className="max-w-6xl mx-auto">
                  <div className="grid md:grid-cols-2 gap-16 md:gap-24 items-center">
                    {/* Photo */}
                    <Reveal><div className="relative">
                      <div className="relative rounded-[3rem] overflow-hidden aspect-[3/4] max-w-sm mx-auto md:mx-0 shadow-2xl">
                        <img 
                          src={WAQAR_PHOTO}
                          alt="Waqar — Founder, The Spark Studios"
                          className="w-full h-full object-cover object-top"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent"/>
                        <div className="absolute bottom-8 left-8 right-8">
                          <div className="flex gap-1 mb-3">
                            {[...Array(5)].map((_, i) => <Star key={i} size={12} fill="#C5A059" className="text-[#C5A059]"/>)}
                          </div>
                          <p className="text-white font-black text-[10px] uppercase tracking-[0.3em]">150+ Productions</p>
                        </div>
                      </div>
                      {/* Decorative accent */}
                      <div className="absolute -top-6 -right-6 w-32 h-32 border border-[#C5A059]/20 rounded-[2rem] hidden md:block"/>
                      <div className="absolute -bottom-6 -left-6 w-20 h-20 bg-[#C5A059]/10 rounded-2xl hidden md:block"/>
                    </div></Reveal>

                    {/* Text */}
                    <Reveal delay={150}><div className="text-white">
                      <p className="text-[10px] font-black text-[#C5A059] tracking-[0.5em] uppercase mb-6">Behind the Lens</p>
                      <h2 className="text-5xl md:text-6xl font-serif italic font-black leading-none mb-10">
                        Meet Waqar.
                      </h2>
                      <div className="space-y-6 text-slate-300 text-base md:text-lg leading-relaxed font-medium">
                        <p>
                          I've had the privilege of being in the room for over a hundred weddings — from intimate Nikkah ceremonies to multi-day South Asian celebrations spanning hundreds of guests. Each one has shaped how I see, anticipate, and document the moments that matter most.
                        </p>
                        <p>
                          My approach is cinematic but never intrusive. I believe the camera should reveal what's already there — the unscripted glances, the emotion between the chaos — not manufacture it.
                        </p>
                        <p>
                          Every proposal I send is personal. Every film I deliver is built to last a lifetime.
                        </p>
                      </div>
                      <div className="mt-12 grid grid-cols-3 gap-6">
                        {[
                          { label: "Productions", value: "150+" },
                          { label: "Years Experience", value: "10+" },
                          { label: "Satisfaction", value: "5★" }
                        ].map((stat, i) => (
                          <div key={i} className="border border-white/10 rounded-2xl p-5 text-center">
                            <p className="text-3xl font-serif italic font-black text-[#C5A059] mb-1"><CountUp value={stat.value}/></p>
                            <p className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500">{stat.label}</p>
                          </div>
                        ))}
                      </div>
                    </div></Reveal>
                  </div>
                </div>
              </section>

              {/* SELECTED STORIES */}
              {proposalData.workLinks && proposalData.workLinks.length > 0 && (
                <section className="bg-slate-950 py-24 md:py-32 px-8 font-black border-t border-white/5">
                  <div className="max-w-5xl mx-auto font-black">
                    <Reveal><div className="text-center mb-16 font-serif">
                      <h2 className="text-3xl md:text-5xl italic text-white mb-8 font-serif leading-none font-black">Selected Stories</h2>
                      <p className="text-[11px] font-black text-slate-500 tracking-[0.4em] uppercase">Recommended Viewing</p>
                    </div></Reveal>
                    <div className="grid sm:grid-cols-2 gap-8 font-black">
                      {proposalData.workLinks.map((link, linkIdx) => (
                        <Reveal key={link.id} delay={linkIdx * 120}><a key={link.id} href={link.url} target="_blank" rel="noopener noreferrer" className="h-full bg-white/5 border border-white/10 p-10 rounded-[3rem] flex items-center justify-between group hover:bg-white/10 transition-all font-black">
                          <div>
                            <h4 className="text-white font-bold text-xl mb-2 font-serif italic leading-none font-black">{link.title}</h4>
                            <div className="flex items-center gap-2">
                                <span className="text-slate-400 text-[10px] tracking-widest uppercase font-black font-sans leading-none">Launch Gallery</span>
                                {link.note && <div className="bg-[#C5A059]/10 text-[#C5A059] px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest leading-none flex items-center gap-1"><LockKeyhole size={10} /> {link.note}</div>}
                            </div>
                          </div>
                          <div className="w-12 h-12 bg-white/10 text-white rounded-full flex items-center justify-center group-hover:bg-[#C5A059] group-hover:scale-110 transition-all shrink-0"><LinkIcon size={18} /></div>
                        </a></Reveal>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* KIND WORDS — now a carousel with Google badge */}
              <section className="bg-[#fafaf9] py-24 md:py-32 px-8 border-y border-slate-100">
                <div className="max-w-6xl mx-auto">
                  <Reveal><div className="text-center mb-16 md:mb-20">
                    <h2 className="text-4xl md:text-6xl font-serif italic mb-8 text-slate-950 leading-none font-black">Kind Words</h2>
                    <div className="flex flex-col items-center gap-4">
                      <GoogleReviewsBadge />
                      <p className="text-[11px] font-black text-slate-400 tracking-[0.5em] uppercase">Trusted by Spark Couples</p>
                    </div>
                  </div></Reveal>
                  <Reveal delay={120}><ReviewCarousel reviews={proposalData.reviews} /></Reveal>
                </div>
              </section>

              {/* FOOTER */}
              <footer className="bg-[#0a0a0a] text-white py-32 md:py-48 px-8 overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]"></div>
                <div className="max-w-6xl mx-auto relative z-10">
                  <div className="grid md:grid-cols-2 gap-24 items-center">
                    <Reveal><div className="text-left leading-relaxed font-black">
                      <h3 className="text-6xl md:text-8xl mb-12 italic leading-none text-white font-serif font-black">Your Legacy Starts Here.</h3>
                      <div className="space-y-12">
                        <div className="flex gap-8">
                          <div className="w-16 h-16 rounded-[1.5rem] border border-white/20 flex items-center justify-center shrink-0 shadow-lg shadow-black/50 font-black"><Clock size={28} className="text-[#C5A059]" strokeWidth={1} /></div>
                          <div className="font-black"><h4 className="font-black text-[11px] tracking-[0.4em] uppercase mb-4 text-[#C5A059]">Duration</h4><p className="text-xl font-semibold text-white tracking-tight leading-tight">Active for 30 days — Valid until {new Date(getExpiryBase(proposalData) + (EXPIRY_DAYS * DAY_MS)).toLocaleDateString()}</p></div>
                        </div>
                        <div className="flex gap-8">
                          <div className="w-16 h-16 rounded-[1.5rem] border border-white/20 flex items-center justify-center shrink-0 shadow-lg shadow-black/50 font-black"><Award size={28} className="text-[#C5A059]" strokeWidth={1} /></div>
                          <div className="font-black"><h4 className="font-black text-[11px] tracking-[0.4em] uppercase mb-4 text-[#C5A059]">Contract</h4><p className="text-xl font-semibold text-white tracking-tight leading-tight">A signed agreement formalizes all details and dates.</p></div>
                        </div>
                      </div>
                    </div></Reveal>
                    <Reveal delay={150}><div className="bg-white text-slate-950 p-12 md:p-24 rounded-[4rem] shadow-2xl relative group overflow-hidden font-black">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-[#C5A059]/5 rounded-bl-[10rem] transition-transform duration-[2s] group-hover:scale-125"></div>
                      <h4 className="text-4xl md:text-6xl font-serif mb-10 italic leading-none font-black font-black">Vision Call</h4>
                      <p className="text-slate-600 mb-16 text-xl leading-relaxed font-medium pr-4">To ensure our artistic styles align, we invite you to a brief 15-minute introductory session.</p>
                      <button onClick={() => openWhatsApp(`Hi Spark Studios! We'd like to schedule a Vision Call for ${proposalData.clientName}.`)} className="w-full bg-[#C5A059] text-white py-8 rounded-[2.5rem] font-black text-[11px] uppercase tracking-[0.5em] shadow-2xl hover:bg-slate-950 transition-all active:scale-95 flex items-center justify-center gap-4">Connect on WhatsApp <MessageCircle size={20} /></button>
                    </div></Reveal>
                  </div>
                  <div className="mt-32 md:mt-48 pt-20 border-t border-white/10 text-center font-black"><p className="text-[11px] uppercase tracking-[1em] opacity-40 font-black">The Spark Studios &copy; 2026</p></div>
                </div>
              </footer>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default App;