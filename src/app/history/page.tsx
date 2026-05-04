import { prisma } from '@/lib/db';
import { ShieldCheck, ShieldAlert, AlertTriangle, ArrowLeft, Calendar, ExternalLink } from 'lucide-react';
import Link from 'next/link';

export default async function HistoryPage() {
  let analyses = [];
  let error = null;

  try {
    analyses = await prisma.storeAnalysis.findMany({
      orderBy: { createdAt: 'desc' },
      include: { reviews: true },
    });
  } catch (e) {
    console.error('Failed to fetch history:', e);
    error = "無法連線至資料庫，請檢查資料庫設定。";
  }

  return (
    <main className="min-h-screen p-6 md:p-12 lg:p-24 relative overflow-hidden">
      <div className="animated-bg"></div>
      
      <div className="max-w-6xl mx-auto space-y-12 relative z-10">
        
        {/* Header */}
        <div className="flex justify-between items-center">
          <Link href="/" className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
            Back to Dashboard
          </Link>
          <h1 className="text-3xl font-bold gradient-text">Analysis History</h1>
        </div>

        {error ? (
          <div className="glass-panel p-12 rounded-3xl text-center space-y-4 border-red-500/30">
            <div className="inline-flex items-center justify-center p-6 bg-red-900/20 rounded-full">
              <ShieldAlert className="w-12 h-12 text-red-500" />
            </div>
            <h2 className="text-2xl font-bold text-red-500">{error}</h2>
            <p className="text-slate-400">請嘗試重新啟動伺服器或檢查 .env 檔案。</p>
          </div>
        ) : analyses.length === 0 ? (
          <div className="glass-panel p-12 rounded-3xl text-center space-y-4">
            <div className="inline-flex items-center justify-center p-6 bg-slate-800 rounded-full">
              <ShieldCheck className="w-12 h-12 text-slate-600" />
            </div>
            <h2 className="text-2xl font-bold">No analyses found yet</h2>
            <p className="text-slate-400">Start by analyzing a Google Maps URL on the dashboard.</p>
            <Link href="/" className="inline-block py-3 px-8 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-all">
              Go to Dashboard
            </Link>
          </div>
        ) : (
          <div className="grid gap-6">
            {analyses.map((analysis) => (
              <div key={analysis.id} className="glass-panel p-6 rounded-3xl space-y-6 hover:border-slate-500/50 transition-all group">
                <div className="flex flex-col md:flex-row justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-500 flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(analysis.createdAt).toLocaleDateString()} {new Date(analysis.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                      {analysis.storeName || 'Unknown Store'}
                    </h2>
                    <div className="text-sm text-slate-400 break-all flex items-center gap-2">
                      {analysis.url}
                      <a href={analysis.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-sm text-slate-400 font-medium">Authenticity</div>
                      <div className={`text-2xl font-bold ${
                        analysis.score > 80 ? 'text-emerald-500' : 
                        analysis.score > 50 ? 'text-amber-500' : 'text-red-500'
                      }`}>
                        {analysis.score}/100
                      </div>
                    </div>
                    <div className="p-3 bg-slate-900/50 rounded-2xl border border-slate-700">
                      {analysis.riskLevel === 'Low' ? (
                        <ShieldCheck className="w-8 h-8 text-emerald-500" />
                      ) : analysis.riskLevel === 'Medium' ? (
                        <AlertTriangle className="w-8 h-8 text-amber-500" />
                      ) : (
                        <ShieldAlert className="w-8 h-8 text-red-500" />
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 border-t border-slate-700/50">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 uppercase tracking-wider font-bold">Total Reviews</div>
                    <div className="text-lg font-medium">{analysis.totalReviews}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 uppercase tracking-wider font-bold">Avg Rating</div>
                    <div className="text-lg font-medium">{(analysis.averageRating || 0).toFixed(1)} ⭐</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 uppercase tracking-wider font-bold">Risk Level</div>
                    <div className={`text-lg font-medium ${
                        analysis.riskLevel === 'Low' ? 'text-emerald-500' : 
                        analysis.riskLevel === 'Medium' ? 'text-amber-500' : 'text-red-500'
                      }`}>{analysis.riskLevel}</div>
                  </div>
                  <div className="flex items-end justify-end">
                     <span className="text-xs text-slate-600">ID: {analysis.id}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
