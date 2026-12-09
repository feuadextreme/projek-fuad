import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../db';
import { dramas, userInteractions } from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

// Helper function to shuffle an array
const shuffle = (array: any[]) => array.sort(() => Math.random() - 0.5);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    let recommendedDramas = [];

    // Fetch all available published dramas, ordered by views descending (for popularity)
    const allDramas = await db.select().from(dramas).where(eq(dramas.status, 'PUBLISHED')).orderBy(desc(dramas.views));

    if (!allDramas || allDramas.length === 0) {
        return NextResponse.json({ data: [] });
    }

    if (!userId) {
        // If no user, return a mix of Top Popular (50%) and Random Discovery (50%)
        const popular = allDramas.slice(0, 15);
        const selectedPopular = shuffle(popular).slice(0, 5);
        const randomPool = allDramas.filter(d => !selectedPopular.find(p => p.id === d.id));
        const selectedRandom = shuffle(randomPool).slice(0, 5);
        
        recommendedDramas = shuffle([...selectedPopular, ...selectedRandom]);
        return NextResponse.json({ data: recommendedDramas });
    }

    // Get user interactions
    const interactions = await db.select().from(userInteractions).where(eq(userInteractions.userId, userId));
    
    if (interactions.length === 0) {
        // No interaction history, return mix of Popular and Random
        const popular = allDramas.slice(0, 15);
        const selectedPopular = shuffle(popular).slice(0, 5);
        const randomPool = allDramas.filter(d => !selectedPopular.find(p => p.id === d.id));
        const selectedRandom = shuffle(randomPool).slice(0, 5);
        
        recommendedDramas = shuffle([...selectedPopular, ...selectedRandom]);
        return NextResponse.json({ data: recommendedDramas });
    }

    // Calculate Tag/Genre weights
    const tagScores: Record<string, number> = {};
    
    interactions.forEach(interaction => {
        const drama = allDramas.find(d => d.id === interaction.dramaId);
        if (drama && drama.tag) {
            if (!tagScores[drama.tag]) tagScores[drama.tag] = 0;
            tagScores[drama.tag] += interaction.weight || 1;
        }
    });

    // Sort tags by highest score
    const sortedTags = Object.entries(tagScores).sort((a, b) => b[1] - a[1]).map(entry => entry[0]);

    if (sortedTags.length === 0) {
        // Fallback if tags are somehow missing
        return NextResponse.json({ data: shuffle(allDramas).slice(0, 10) });
    }

    const topTag = sortedTags[0];
    const secondTag = sortedTags.length > 1 ? sortedTags[1] : topTag; // Optional secondary tag

    // 1. CONTENT-BASED (Personalized) - 50% (5 dramas)
    const contentBasedPool = allDramas.filter(d => d.tag === topTag || d.tag === secondTag);
    const selectedContent = shuffle(contentBasedPool).slice(0, 5);

    // 2. POPULARITY (Trending) - 30% (3 dramas)
    // Avoid duplicates with selectedContent
    const popularPool = allDramas.filter(d => !selectedContent.find(c => c.id === d.id)).slice(0, 20); // Top 20 remaining
    const selectedPopular = shuffle(popularPool).slice(0, 3);

    // 3. DISCOVERY (Random New/Other genres) - 20% (2 dramas)
    const randomPool = allDramas.filter(d => 
        !selectedContent.find(c => c.id === d.id) && 
        !selectedPopular.find(p => p.id === d.id)
    );
    const selectedRandom = shuffle(randomPool).slice(0, 2);

    // Combine all
    recommendedDramas = [...selectedContent, ...selectedPopular, ...selectedRandom];
    
    // Shuffle the final list to mix them so it feels completely organic
    recommendedDramas = shuffle(recommendedDramas);

    return NextResponse.json({ data: recommendedDramas });

  } catch (error: any) {
    console.error('Error generating recommendations:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
