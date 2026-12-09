import { NextResponse } from 'next/server';
import { sqlite } from '../../../db';

export async function POST(request: Request) {
  try {
    const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    
    // Find all guest users
    const guests = sqlite.prepare("SELECT id FROM users WHERE email = 'guest@mdtv.local'").all() as { id: string }[];
    
    let deletedCount = 0;
    
    for (const guest of guests) {
       let isInactive = true;
       
       try {
          const session = sqlite.prepare("SELECT last_heartbeat_at FROM active_sessions WHERE user_id = ?").get(guest.id) as { last_heartbeat_at: number } | undefined;
          if (session) {
              if (session.last_heartbeat_at > thirtyDaysAgo) {
                  continue; // Skip, this guest is still active
              }
          }
        } catch (e) {
          // If table active_sessions doesn't exist or error, assume inactive if we can't prove otherwise
        }
       
       if (isInactive) {
           // Delete user and related data
           try { sqlite.prepare("DELETE FROM watch_history WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM ad_views WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM leaderboards WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM user_points WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM referrals WHERE inviter_id = ? OR invitee_id = ?").run(guest.id, guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM reward_claims WHERE user_id = ?").run(guest.id); } catch(e){}
           sqlite.prepare("DELETE FROM users WHERE id = ?").run(guest.id);
           try { sqlite.prepare("DELETE FROM active_sessions WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM watch_history WHERE user_id = ?").run(guest.id); } catch(e){}
           try { sqlite.prepare("DELETE FROM leaderboards WHERE user_id = ?").run(guest.id); } catch(e){}
           deletedCount++;
       }
    }

    return NextResponse.json({ success: true, deletedCount, message: `Berhasil membersihkan ${deletedCount} akun Guest mati.` });
  } catch (error: any) {
    console.error('Cleanup guests error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
