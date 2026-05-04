'use client';

import { useState, useEffect } from 'react';
import { Search, ShieldAlert, ShieldCheck, AlertTriangle, Loader2, Star, MapPin, Upload, Navigation, Store, ChevronRight } from 'lucide-react';
import { analyzeReviews, AnalysisResult, Review } from '@/lib/analyzer';

interface SearchResult {
  name: string;
  rating: string;
  type: string;
  address: string;
  url: string;
  thumbnail: string;
}

export default function Home() {
  const [url, setUrl] = useState('');
  const [maxReviews, setMaxReviews] = useState(50);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ analysis: AnalysisResult; reviews: Review[] } | null>(null);
  const [mode, setMode] = useState<'url' | 'upload' | 'search'>('search');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<'idle' | 'loading' | 'granted' | 'denied'>('idle');

  // Request geolocation when search mode is selected
  useEffect(() => {
    if (mode === 'search' && locationStatus === 'idle') {
      setLocationStatus('loading');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLocationStatus('granted');
        },
        () => {
          setLocationStatus('denied');
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    }
  }, [mode, locationStatus]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !coords) return;

    setSearching(true);
    setSearchResults([]);
    setError('');

    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, lat: coords.lat, lng: coords.lng }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '搜尋失敗');
      setSearchResults(data.results || []);
      if ((data.results || []).length === 0) {
        setError('找不到相關結果，請嘗試其他關鍵字。');
      }
    } catch (err: any) {
      setError(err.message || '搜尋時發生錯誤');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectRestaurant = (restaurant: SearchResult) => {
    setUrl(restaurant.url);
    setMode('url');
    setSearchResults([]);
    // Auto-trigger analysis
    setTimeout(() => {
      const form = document.querySelector('form');
      if (form) form.requestSubmit();
    }, 100);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (Array.isArray(json)) {
          const analysis = analyzeReviews(json);
          setResult({ analysis, reviews: json });
          setError('');
        } else {
          throw new Error('Invalid JSON format. Expected an array of reviews.');
        }
      } catch (err: any) {
        setError(err.message || 'Error parsing JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      setError('Please enter a valid Google Maps URL');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, maxReviews }),
      });
      
      const responseText = await res.text();
      let data;
      
      try {
        data = JSON.parse(responseText);
      } catch (e) {
        throw new Error(`Invalid response from server: ${responseText.slice(0, 100)}...`);
      }

      if (!res.ok) {
        throw new Error(data.error || 'Failed to scrape reviews');
      }

      if (!data.reviews || data.reviews.length === 0) {
        throw new Error('No reviews found. Please ensure the URL is correct and directly points to a place.');
      }

      // Use the analysis already calculated by the backend if available
      const analysis = data.analysis || analyzeReviews(data.reviews);
      setResult({ analysis, reviews: data.reviews });
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen p-6 md:p-12 lg:p-24 relative overflow-hidden">
      <div className="animated-bg"></div>
      
      <div className="max-w-6xl mx-auto space-y-12">
        
        {/* Header */}
        <div className="text-center space-y-4 relative z-10">
          <div className="flex justify-between items-center mb-8">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-8 h-8 text-blue-400" />
              <span className="text-2xl font-bold gradient-text">MapAuth</span>
            </div>
            <a href="/history" className="text-sm font-medium text-slate-400 hover:text-white transition-colors bg-slate-800/50 px-4 py-2 rounded-full border border-slate-700">
              View History
            </a>
          </div>
          
          <div className="inline-flex items-center justify-center p-3 bg-blue-500/10 rounded-full mb-4">
            <ShieldCheck className="w-10 h-10 text-blue-400" />
          </div>
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight">
            <span className="gradient-text">MapAuth</span>
          </h1>
          <p className="text-xl text-slate-400 max-w-2xl mx-auto">
            Advanced heuristic engine to detect fake, inflated, or suspicious reviews on Google Maps. 
            Protect your business decisions with AI-powered authenticity analysis.
          </p>
        </div>

        {/* Input Section */}
        <div className="glass-panel p-8 rounded-3xl relative z-10 max-w-3xl mx-auto">
          
          <div className="flex gap-4 mb-6 border-b border-slate-700/50 pb-4">
            <button 
              className={`pb-2 text-sm font-medium transition-colors ${mode === 'search' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400 hover:text-slate-300'}`}
              onClick={() => setMode('search')}
            >
              <span className="flex items-center gap-1.5"><Navigation className="w-4 h-4" /> 搜尋附近</span>
            </button>
            <button 
              className={`pb-2 text-sm font-medium transition-colors ${mode === 'url' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400 hover:text-slate-300'}`}
              onClick={() => setMode('url')}
            >
              <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" /> URL 輸入</span>
            </button>
            <button 
              className={`pb-2 text-sm font-medium transition-colors ${mode === 'upload' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-slate-400 hover:text-slate-300'}`}
              onClick={() => setMode('upload')}
            >
              <span className="flex items-center gap-1.5"><Upload className="w-4 h-4" /> JSON 上傳</span>
            </button>
          </div>

          {/* Search Mode */}
          {mode === 'search' && (
            <div className="space-y-6">
              {locationStatus === 'loading' && (
                <div className="flex items-center justify-center gap-3 py-8 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>正在取得您的位置...</span>
                </div>
              )}

              {locationStatus === 'denied' && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-400 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">無法取得定位</p>
                    <p className="text-sm mt-1 text-amber-400/70">請在瀏覽器設定中允許定位權限，或切換到「URL 輸入」模式手動輸入。</p>
                  </div>
                </div>
              )}

              {locationStatus === 'granted' && coords && (
                <>
                  <div className="flex items-center gap-2 text-sm text-emerald-400 mb-2">
                    <Navigation className="w-4 h-4" />
                    <span>已取得定位（{coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}）</span>
                  </div>
                  <form onSubmit={handleSearch} className="space-y-4">
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="搜尋餐廳類型（例如：拉麵、咖啡廳、火鍋...）"
                        className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-4 pl-12 pr-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={searching}
                      className="w-full py-4 px-6 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_30px_rgba(37,99,235,0.5)]"
                    >
                      {searching ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          搜尋中...
                        </>
                      ) : (
                        <>
                          <Search className="w-5 h-5" />
                          搜尋附近餐廳
                        </>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>
          )}

          {/* URL Mode */}
          {mode === 'url' && (
            <form onSubmit={handleAnalyze} className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-300">Google Maps URL</label>
                <div className="relative">
                  <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5" />
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://www.google.com/maps/place/..."
                    className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-4 pl-12 pr-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                    required
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-6 items-end">
                <div className="space-y-2 w-full sm:w-1/3">
                  <label className="text-sm font-medium text-slate-300">Max Reviews</label>
                  <input
                    type="number"
                    value={maxReviews}
                    onChange={(e) => setMaxReviews(parseInt(e.target.value) || 50)}
                    min={10}
                    max={200}
                    className="w-full bg-slate-900/50 border border-slate-700 rounded-xl py-4 px-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full sm:w-2/3 py-4 px-6 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_30px_rgba(37,99,235,0.5)]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Analyzing Data...
                    </>
                  ) : (
                    <>
                      <Search className="w-5 h-5" />
                      Analyze Authenticity
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Upload Mode */}
          {mode === 'upload' && (
            <div className="space-y-6">
              <div className="space-y-2 text-center py-8">
                <Upload className="w-12 h-12 text-slate-500 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-white">Upload Manually Scraped Data</h3>
                <p className="text-sm text-slate-400 mb-4">
                  Run <code className="bg-slate-800 px-2 py-1 rounded">node scripts/manual_scrape.mjs &lt;url&gt;</code> locally and upload the generated JSON file here.
                </p>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="block w-full text-sm text-slate-400 file:mr-4 file:py-3 file:px-6 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-500 transition-all cursor-pointer"
                />
              </div>
            </div>
          )}
          
          {error && (
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 flex items-start gap-3 mt-6">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p>{error}</p>
            </div>
          )}
        </div>

        {/* Search Results */}
        {searchResults.length > 0 && (
          <div className="space-y-4 relative z-10 max-w-3xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Store className="w-5 h-5 text-blue-400" />
              附近的餐廳
              <span className="text-sm font-normal text-slate-400 ml-2">（{searchResults.length} 間）</span>
            </h2>
            <div className="space-y-3">
              {searchResults.map((r, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSelectRestaurant(r)}
                  className="w-full glass-panel rounded-2xl p-4 flex items-center gap-4 hover:border-blue-500/40 hover:bg-slate-800/50 transition-all duration-200 group text-left"
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 bg-slate-800">
                    {r.thumbnail ? (
                      <img src={r.thumbnail} alt={r.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Store className="w-6 h-6 text-slate-600" />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-white truncate">{r.name}</div>
                    <div className="flex items-center gap-2 mt-1">
                      {r.rating && (
                        <span className="flex items-center gap-1 text-sm text-amber-400">
                          <Star className="w-3.5 h-3.5 fill-amber-400" />
                          {r.rating}
                        </span>
                      )}
                      <span className="text-xs text-slate-500">{r.type}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">{r.address}</div>
                  </div>

                  {/* Arrow */}
                  <div className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="flex items-center gap-1 text-xs text-blue-400 font-medium">
                      分析
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Skeleton loading for search */}
        {searching && (
          <div className="space-y-3 relative z-10 max-w-3xl mx-auto">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className="glass-panel rounded-2xl p-4 flex items-center gap-4 animate-pulse">
                <div className="w-16 h-16 rounded-xl bg-slate-700/50" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-700/50 rounded w-2/3" />
                  <div className="h-3 bg-slate-700/30 rounded w-1/3" />
                  <div className="h-3 bg-slate-700/30 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Results Section */}
        {result && (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-700">
            {/* Dashboard Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Score Card */}
              <div className="glass-panel p-6 rounded-3xl flex flex-col items-center justify-center text-center space-y-4">
                <h3 className="text-slate-400 font-medium">Authenticity Score</h3>
                <div className="relative">
                  <svg className="w-32 h-32 transform -rotate-90">
                    <circle cx="64" cy="64" r="56" className="stroke-slate-800" strokeWidth="12" fill="none" />
                    <circle 
                      cx="64" cy="64" r="56" 
                      className={`stroke-current transition-all duration-1000 ease-out ${
                        result.analysis.score > 80 ? 'text-emerald-500' : 
                        result.analysis.score > 50 ? 'text-amber-500' : 'text-red-500'
                      }`} 
                      strokeWidth="12" 
                      fill="none" 
                      strokeDasharray="351.8"
                      strokeDashoffset={351.8 - (351.8 * result.analysis.score) / 100}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-4xl font-bold">{result.analysis.score}</span>
                  </div>
                </div>
              </div>

              {/* Risk Level */}
              <div className="glass-panel p-6 rounded-3xl flex flex-col justify-center space-y-4">
                <h3 className="text-slate-400 font-medium">Risk Assessment</h3>
                <div className="flex items-center gap-4">
                  {result.analysis.riskLevel === 'Low' ? (
                    <ShieldCheck className="w-16 h-16 text-emerald-500" />
                  ) : result.analysis.riskLevel === 'Medium' ? (
                    <AlertTriangle className="w-16 h-16 text-amber-500" />
                  ) : (
                    <ShieldAlert className="w-16 h-16 text-red-500" />
                  )}
                  <div>
                    <div className={`text-3xl font-bold ${
                      result.analysis.riskLevel === 'Low' ? 'text-emerald-500' : 
                      result.analysis.riskLevel === 'Medium' ? 'text-amber-500' : 'text-red-500'
                    }`}>
                      {result.analysis.riskLevel} Risk
                    </div>
                    <p className="text-sm text-slate-400 mt-1">
                      Based on {result.analysis.stats.totalReviews} reviews analyzed
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Stats */}
              <div className="glass-panel p-6 rounded-3xl flex flex-col justify-center">
                <h3 className="text-slate-400 font-medium mb-4">Review Distribution</h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1"><Star className="w-3 h-3 fill-amber-400 text-amber-400"/> 5 Stars</span>
                      <span>{result.analysis.stats.fiveStarCount}</span>
                    </div>
                    <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-amber-400 rounded-full" 
                        style={{ width: `${(result.analysis.stats.fiveStarCount / result.analysis.stats.totalReviews) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="flex items-center gap-1"><Star className="w-3 h-3 fill-slate-400 text-slate-400"/> Empty Text</span>
                      <span>{result.analysis.stats.emptyTextCount}</span>
                    </div>
                    <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-slate-400 rounded-full" 
                        style={{ width: `${(result.analysis.stats.emptyTextCount / result.analysis.stats.totalReviews) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Warnings */}
            {result.analysis.flags.length > 0 && (
              <div className="glass-panel p-6 rounded-3xl border border-red-500/20">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-red-400">
                  <ShieldAlert className="w-6 h-6" /> Suspicious Patterns Detected
                </h3>
                <ul className="space-y-3">
                  {result.analysis.flags.map((flag, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-slate-300 bg-red-500/5 p-4 rounded-xl">
                      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                      {flag}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Raw Data List */}
            <div className="glass-panel rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/50">
                <h3 className="text-xl font-bold">Extracted Reviews</h3>
                <span className="px-3 py-1 bg-slate-700 rounded-full text-xs font-medium">
                  {result.reviews.length} total
                </span>
              </div>
              <div className="divide-y divide-slate-700/50 max-h-[600px] overflow-y-auto">
                {result.reviews.map((review, idx) => (
                  <div key={idx} className="p-6 hover:bg-slate-800/30 transition-colors">
                    <div className="flex justify-between items-start mb-2">
                      <div className="font-medium text-white">{review.username}</div>
                      <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-md text-sm">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                        <span className="font-bold">{review.stars}</span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 mb-3">{review.time}</div>
                    <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                      {review.text || <span className="text-slate-600 italic">No text provided</span>}
                    </p>
                    {review.images && review.images.length > 0 && (
                      <div className="flex gap-2 mt-4 overflow-x-auto pb-2">
                        {review.images.map((img, i) => (
                          <img key={i} src={img} alt="Review" className="w-20 h-20 object-cover rounded-lg border border-slate-700" />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </div>
    </main>
  );
}
