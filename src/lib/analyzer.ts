export interface Review {
  username: string;
  stars: number;
  time: string;
  text: string;
  images: string[];
}

export interface AnalysisResult {
  score: number; // 0-100, higher is more authentic
  riskLevel: 'Low' | 'Medium' | 'High';
  flags: string[];
  stats: {
    totalReviews: number;
    averageRating: number;
    emptyTextCount: number;
    fiveStarCount: number;
    oneStarCount: number;
  };
}

export function analyzeReviews(reviews: Review[]): AnalysisResult {
  if (!reviews || reviews.length === 0) {
    return {
      score: 0,
      riskLevel: 'High',
      flags: ['沒有足夠的評論資料可以分析。'],
      stats: { totalReviews: 0, averageRating: 0, emptyTextCount: 0, fiveStarCount: 0, oneStarCount: 0 },
    };
  }

  const stats = {
    totalReviews: reviews.length,
    averageRating: 0,
    emptyTextCount: 0,
    fiveStarCount: 0,
    oneStarCount: 0,
    shortTextCount: 0,
  };

  let totalStars = 0;
  const flags: string[] = [];

  reviews.forEach(review => {
    totalStars += review.stars;
    
    if (review.stars === 5) stats.fiveStarCount++;
    if (review.stars === 1) stats.oneStarCount++;
    
    if (!review.text || review.text.trim() === '') {
      stats.emptyTextCount++;
    } else if (review.text.length < 10) {
      stats.shortTextCount++;
    }
  });

  stats.averageRating = totalStars / reviews.length;

  let score = 100;

  // Heuristic 1: Too many 5-star reviews without any text
  const emptyFiveStarRatio = stats.emptyTextCount / reviews.length;
  if (emptyFiveStarRatio > 0.4) {
    score -= 25;
    flags.push(`超過 ${(emptyFiveStarRatio * 100).toFixed(0)}% 的評論沒有留下文字內容，這通常是洗評價的特徵。`);
  }

  // Heuristic 2: Very high percentage of 5-star reviews
  const fiveStarRatio = stats.fiveStarCount / reviews.length;
  if (fiveStarRatio > 0.9 && reviews.length > 20) {
    score -= 15;
    flags.push(`5 星評價比例過高 (${(fiveStarRatio * 100).toFixed(0)}%)，可能存在操作評價的情形。`);
  }

  // Heuristic 3: High percentage of very short reviews (e.g. "Good", "Nice")
  const shortTextRatio = stats.shortTextCount / reviews.length;
  if (shortTextRatio > 0.3) {
    score -= 10;
    flags.push(`大量評論的文字內容過短（低於 10 個字），缺乏真實消費細節。`);
  }

  // Heuristic 4: Polarized reviews (lots of 5s and 1s, but no 2,3,4s)
  const middleStarsCount = reviews.length - stats.fiveStarCount - stats.oneStarCount;
  if (reviews.length > 20 && middleStarsCount / reviews.length < 0.1 && (stats.fiveStarCount > 0 && stats.oneStarCount > 0)) {
    score -= 20;
    flags.push(`評價分佈極端（只有 5 星和 1 星），可能是真實顧客與假評價在拉鋸。`);
  }

  // Determine Risk Level
  let riskLevel: 'Low' | 'Medium' | 'High' = 'Low';
  if (score < 50) riskLevel = 'High';
  else if (score < 80) riskLevel = 'Medium';

  return {
    score: Math.max(0, score),
    riskLevel,
    flags,
    stats,
  };
}
