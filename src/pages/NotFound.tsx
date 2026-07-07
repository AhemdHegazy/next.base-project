import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { Home, ArrowRight, Compass } from "lucide-react";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      setMousePos({
        x: (e.clientX / window.innerWidth - 0.5) * 20,
        y: (e.clientY / window.innerHeight - 0.5) * 20,
      });
    };
    window.addEventListener("mousemove", handler);
    return () => window.removeEventListener("mousemove", handler);
  }, []);

  return (
    <div
      dir="rtl"
      className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden"
      style={{ background: "linear-gradient(145deg, #082f2c 0%, #0f4f47 40%, #38a093 100%)" }}
    >
      {/* Dot grid */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity: 0.06 }}>
        <defs>
          <pattern id="dots-404" x="0" y="0" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.5" fill="white" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dots-404)" />
      </svg>

      {/* Ambient orbs */}
      <div
        className="absolute w-[500px] h-[500px] rounded-full pointer-events-none transition-transform duration-700 ease-out"
        style={{
          background: "radial-gradient(circle, rgba(45,212,191,0.15) 0%, transparent 70%)",
          top: "10%",
          right: "10%",
          transform: `translate(${mousePos.x * 0.4}px, ${mousePos.y * 0.4}px)`,
        }}
      />
      <div
        className="absolute w-[400px] h-[400px] rounded-full pointer-events-none transition-transform duration-1000 ease-out"
        style={{
          background: "radial-gradient(circle, rgba(232,106,74,0.12) 0%, transparent 70%)",
          bottom: "10%",
          left: "10%",
          transform: `translate(${-mousePos.x * 0.3}px, ${-mousePos.y * 0.3}px)`,
        }}
      />

      {/* Decorative rings */}
      <div className="absolute top-[-80px] right-[-80px] w-72 h-72 rounded-full border border-white/10 pointer-events-none" />
      <div className="absolute bottom-[-60px] left-[-60px] w-56 h-56 rounded-full border border-white/8 pointer-events-none" />

      {/* Content */}
      <div className="relative z-10 text-center px-6 max-w-lg">
        {/* Logo */}
        <div className="mb-10">
          <img
            src="/branding/logo-w.png"
            alt="Future Skills"
            className="h-10 object-contain mx-auto opacity-80"
          />
        </div>

        {/* Compass icon */}
        <div
          className="inline-flex items-center justify-center w-24 h-24 rounded-3xl mb-8 mx-auto"
          style={{
            background: "rgba(255,255,255,0.1)",
            border: "1px solid rgba(255,255,255,0.2)",
            boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
          }}
        >
          <Compass className="h-12 w-12 text-white" strokeWidth={1.5} />
        </div>

        {/* 404 number */}
        <div
          className="font-black mb-4 leading-none select-none"
          style={{
            fontSize: "clamp(80px, 18vw, 160px)",
            background: "linear-gradient(135deg, rgba(255,255,255,0.9) 0%, rgba(45,212,191,0.7) 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            backgroundClip: "text",
            filter: "drop-shadow(0 4px 24px rgba(56,160,147,0.4))",
          }}
        >
          404
        </div>

        {/* Message */}
        <h2 className="text-2xl font-bold text-white mb-3">الصفحة غير موجودة</h2>
        <p className="text-white/60 text-base leading-relaxed mb-10">
          يبدو أن هذه الصفحة لا وجود لها. ربما تم نقلها أو حذفها أو أن الرابط خاطئ.
        </p>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-xl text-white font-semibold text-sm transition-all duration-200 hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
            style={{
              background: "linear-gradient(135deg, #38a093 0%, #2dd4bf 100%)",
              boxShadow: "0 4px 20px rgba(56,160,147,0.45)",
            }}
          >
            <Home className="h-4 w-4" />
            الصفحة الرئيسية
          </button>

          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2.5 px-7 py-3.5 rounded-xl text-white font-semibold text-sm transition-all duration-200 hover:bg-white/15"
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.18)",
            }}
          >
            <ArrowRight className="h-4 w-4" />
            العودة للخلف
          </button>
        </div>

        {/* Path hint */}
        <p className="mt-8 text-white/30 text-xs font-mono" dir="ltr">
          {location.pathname}
        </p>
      </div>

      {/* Bottom tag */}
      <p className="absolute bottom-6 text-white/25 text-xs">
        © {new Date().getFullYear()} Future Skills. All rights reserved.
      </p>
    </div>
  );
};

export default NotFound;
