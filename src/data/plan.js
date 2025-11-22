// src/data/plan.js
export const PLAN = [
    { id: "Video1naked", src: "/Videos/Video1naked.mp4", ai: false, post: false },
    { id: "Video2naked", src: "/Videos/Video2naked.mp4", ai: false, post: false },
    { id: "Video3naked", src: "/Videos/Video3naked.mp4", ai: false, post: false },
    { id: "Video4naked", src: "/Videos/Video4naked.mp4", ai: false, post: false },
    { id: "Video5naked", src: "/Videos/Video5naked.mp4", ai: false, post: false },
    { id: "Video6naked", src: "/Videos/Video6naked.mp4", ai: false, post: false },
  
    { id: "Video1", src: "/Videos/Video1.mp4", ai: true, post: true },
    { id: "Video2", src: "/Videos/Video2.mp4", ai: true, post: true },
    { id: "Video3", src: "/Videos/Video3.mp4", ai: true, post: true },
    { id: "Video4", src: "/Videos/Video4.mp4", ai: true, post: true },
    { id: "Video5", src: "/Videos/Video5.mp4", ai: true, post: true },
    { id: "Video6", src: "/Videos/Video6.mp4", ai: true, post: true },
  ];
  
  // Unique list of URLs we want to preload
export const VIDEO_SOURCES = Array.from(new Set(PLAN.map(p => p.src)));
  