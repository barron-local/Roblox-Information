import { useState, useEffect } from 'react';
import { Search, ShieldCheck, User, Users, UserPlus, Terminal, ArrowLeft, Copy, Check } from 'lucide-react';
import './index.css';

interface UserData {
  id: number;
  name: string;
  displayName: string;
  description: string;
  created: string;
  isBanned: boolean;
  hasVerifiedBadge: boolean;
}

interface UserStats {
  followers: number;
  followings: number;
  friends: number;
}

interface Collectible {
  assetId: number;
  name: string;
  recentAveragePrice: number | null;
  imageUrl?: string;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy text: ', err);
    }
  };

  return (
    <button
      className={`copy-code-btn ${copied ? 'copied' : ''}`}
      onClick={handleCopy}
      title="Copy to clipboard"
      type="button"
    >
      {copied ? (
        <>
          <Check size={14} className="copy-icon" />
          <span>Copied!</span>
        </>
      ) : (
        <>
          <Copy size={14} className="copy-icon" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function App() {
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [userData, setUserData] = useState<UserData | null>(null);
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [collectibles, setCollectibles] = useState<Collectible[] | null>(null);
  const [equipped, setEquipped] = useState<Collectible[] | null>(null);
  const [inventory, setInventory] = useState<Collectible[] | null>(null);
  const [activeTab, setActiveTab] = useState<'about' | 'avatar' | 'inventory' | 'limiteds'>('about');
  const [view, setView] = useState<'search' | 'docs'>('search');
  const [codeLang, setCodeLang] = useState<'curl' | 'js' | 'python' | 'php' | 'go'>('curl');

  // Simple client-side routing
  useEffect(() => {
    const handleLocationChange = () => {
      const path = window.location.pathname;
      if (path === '/docs' || path === '/api' || path === '/api-docs') {
        setView('docs');
      } else {
        setView('search');
      }
    };

    handleLocationChange(); // Check initial route
    window.addEventListener('popstate', handleLocationChange);
    return () => window.removeEventListener('popstate', handleLocationChange);
  }, []);

  const navigateTo = (newView: 'search' | 'docs') => {
    setView(newView);
    window.history.pushState({}, '', newView === 'docs' ? '/docs' : '/');
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US', {
      notation: 'compact',
      compactDisplay: 'short'
    }).format(num);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const runSearch = async (query: string) => {
    const input = query.trim();
    if (!input) {
      setError('Please enter a Roblox username or User ID to search.');
      return;
    }

    setLoading(true);
    setError(null);
    setUserData(null);
    setUserStats(null);
    setAvatarUrl(null);
    setCollectibles(null);
    setEquipped(null);
    setInventory(null);
    setActiveTab('about');

    try {
      let userId: number | null = null;

      // If the input is purely numbers, it could be a User ID
      if (/^\d+$/.test(input)) {
        try {
          const testIdRes = await fetch(`/proxy/users/v1/users/${input}`);
          if (testIdRes.ok) {
            userId = parseInt(input, 10);
          }
        } catch (e) {
          // Ignore and fallback to username
        }
      }

      // Fallback to username search if not found as ID
      if (!userId) {
        const searchRes = await fetch('/proxy/users/v1/usernames/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usernames: [input], excludeBannedUsers: false })
        });
        
        if (!searchRes.ok) throw new Error('Failed to fetch user');
        const searchData = await searchRes.json();
        
        if (!searchData.data || searchData.data.length === 0) {
          throw new Error('User not found. Please check the spelling or User ID.');
        }

        userId = searchData.data[0].id;
      }

      const [userRes, avatarRes, followersRes, followingsRes, friendsRes] = await Promise.all([
        fetch(`/proxy/users/v1/users/${userId}`),
        fetch(`/proxy/thumbnails/v1/users/avatar-headshot?userIds=${userId}&size=420x420&format=Png&isCircular=false`),
        fetch(`/proxy/friends/v1/users/${userId}/followers/count`),
        fetch(`/proxy/friends/v1/users/${userId}/followings/count`),
        fetch(`/proxy/friends/v1/users/${userId}/friends/count`)
      ]);

      if (!userRes.ok) throw new Error('Failed to fetch user details');
      
      const userData = await userRes.json();
      const avatarData = await avatarRes.json();
      const followersData = await followersRes.json();
      const followingsData = await followingsRes.json();
      const friendsData = await friendsRes.json();

      setUserData(userData);
      setUserStats({
        followers: followersData.count || 0,
        followings: followingsData.count || 0,
        friends: friendsData.count || 0
      });
      
      if (avatarData.data && avatarData.data.length > 0) {
        setAvatarUrl(avatarData.data[0].imageUrl);
      }

      // Show profile immediately; load secondary tabs in parallel
      setLoading(false);

      const fetchCollectibles = async () => {
        const invRes = await fetch(`/proxy/inventory/v1/users/${userId}/assets/collectibles?limit=10`);
        let colData: Collectible[] = [];
        if (invRes.ok) {
          const invJson = await invRes.json();
          if (invJson.data && invJson.data.length > 0) {
            colData = invJson.data.slice(0, 8);
            const assetIds = colData.map(c => c.assetId).join(',');
            const thumbRes = await fetch(`/proxy/thumbnails/v1/assets?assetIds=${assetIds}&size=150x150&format=Png&isCircular=false`);
            if (thumbRes.ok) {
              const thumbJson = await thumbRes.json();
              colData = colData.map(c => {
                const thumb = thumbJson.data?.find((t: any) => t.targetId === c.assetId);
                return { ...c, imageUrl: thumb?.imageUrl };
              });
            }
          }
        }
        setCollectibles(colData.length > 0 ? colData : null);
      };

      const fetchEquipped = async () => {
        const wearRes = await fetch(`/proxy/avatar/v1/users/${userId}/currently-wearing`);
        if (!wearRes.ok) return;
        const wearJson = await wearRes.json();
        if (!wearJson.assetIds || wearJson.assetIds.length === 0) return;

        const topAssets = wearJson.assetIds.slice(0, 8);
        const assetIdsString = topAssets.join(',');

        const [eqThumbRes, eqData] = await Promise.all([
          fetch(`/proxy/thumbnails/v1/assets?assetIds=${assetIdsString}&size=150x150&format=Png&isCircular=false`),
          Promise.all(topAssets.map(async (id: number) => {
            let name = "Unknown Item";
            try {
              const detRes = await fetch(`/proxy/economy/v2/assets/${id}/details`);
              if (detRes.ok) {
                const detJson = await detRes.json();
                name = detJson.Name || name;
              }
            } catch {
              // ignore error for individual item
            }
            return { assetId: id, name };
          }))
        ]);

        const thumbMap: Record<number, string> = {};
        if (eqThumbRes.ok) {
          const eqThumbJson = await eqThumbRes.json();
          eqThumbJson.data?.forEach((t: any) => {
            thumbMap[t.targetId] = t.imageUrl;
          });
        }

        const merged: Collectible[] = eqData.map(item => ({
          ...item,
          recentAveragePrice: null,
          imageUrl: thumbMap[item.assetId]
        }));
        setEquipped(merged.length > 0 ? merged : null);
      };

      const fetchFullInventory = async () => {
        const fullInvRes = await fetch(`/proxy/inventory/v2/users/${userId}/inventory?assetTypes=Hat,HairAccessory,FaceAccessory,NeckAccessory,ShoulderAccessory,FrontAccessory,BackAccessory,WaistAccessory&limit=100&sortOrder=Desc`);
        if (!fullInvRes.ok) return;
        const fullInvJson = await fullInvRes.json();
        if (!fullInvJson.data || fullInvJson.data.length === 0) return;

        const invAssets = fullInvJson.data;
        const assetIdsString = invAssets.map((i: any) => i.assetId).join(',');
        const invThumbRes = await fetch(`/proxy/thumbnails/v1/assets?assetIds=${assetIdsString}&size=150x150&format=Png&isCircular=false`);
        const thumbMap: Record<number, string> = {};
        if (invThumbRes.ok) {
          const invThumbJson = await invThumbRes.json();
          invThumbJson.data?.forEach((t: any) => {
            thumbMap[t.targetId] = t.imageUrl;
          });
        }

        const invData: Collectible[] = invAssets.map((item: any) => ({
          assetId: item.assetId,
          name: item.name,
          recentAveragePrice: null,
          imageUrl: thumbMap[item.assetId]
        }));
        setInventory(invData.length > 0 ? invData : null);
      };

      await Promise.allSettled([fetchCollectibles(), fetchEquipped(), fetchFullInventory()]);

    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(search);
  };

  return (
    <div className="app-container">
      <button 
        onClick={() => navigateTo(view === 'docs' ? 'search' : 'docs')} 
        className="api-docs-toggle"
      >
        {view === 'docs' ? (
          <><ArrowLeft size={16} className="lucide-arrow-left" /> กลับสู่หน้าค้นหา</>
        ) : (
          <><Terminal size={16} className="lucide-terminal" /> Developer API</>
        )}
      </button>

      <header>
        <h1>Roblox Info</h1>
        <p>Player statistics and profile intelligence</p>
      </header>

      {view === 'docs' ? (
        <div className="profile-card docs-card">
          <h2>คู่มือการใช้งาน API (สำหรับนักพัฒนา)</h2>
          <p>API นี้ช่วยให้นักพัฒนาสามารถดึงข้อมูลโปรไฟล์ สถิติ และรายละเอียดผู้เล่นใน Roblox ได้ครบจบใน Request เดียว โดยไม่ต้องยุ่งยากไปดึงจากหลายๆ แหล่งของระบบ Roblox ครับ</p>
          
          <h3>1. การยืนยันตัวตน (Authentication)</h3>
          <p>เนื่องจากระบบนี้เป็นแบบ No DB คุณต้องแนบ <strong>API Key</strong> ไปกับ Header ของทุกคำขอเพื่อยืนยันตัวตนเสมอครับ</p>
          <div className="curl-preview-header">
            <span>Header</span>
            <CopyButton text={`x-api-key: rblx_live_9f4c2a8e1b7d3065a9c4e2f81d3b7a60`} />
          </div>
          <pre><code>x-api-key: rblx_live_9f4c2a8e1b7d3065a9c4e2f81d3b7a60</code></pre>
          
          <h3>2. เส้นทาง API (Endpoints &amp; ตัวอย่างการเรียก)</h3>

          <div className="tabs-container" style={{ marginBottom: '0.5rem' }}>
            {([
              { id: 'curl', label: 'cURL' },
              { id: 'js', label: 'JavaScript' },
              { id: 'python', label: 'Python' },
              { id: 'php', label: 'PHP' },
              { id: 'go', label: 'Go' }
            ] as const).map((lang) => (
              <button
                key={lang.id}
                type="button"
                className={`tab-button ${codeLang === lang.id ? 'active' : ''}`}
                onClick={() => setCodeLang(lang.id)}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <div className="docs-container">
            {([
              {
                path: '/api/user/:id_or_username',
                urlPath: '/api/user/<username_or_id>',
                desc: 'ดึงข้อมูลโปรไฟล์หลัก (ชื่อ, Avatar, วันสมัคร, สถิติผู้ติดตาม/เพื่อน) — รองรับทั้ง Username และ User ID'
              },
              {
                path: '/api/inventory/:id',
                urlPath: '/api/inventory/<user_id>',
                desc: 'ดึงข้อมูลไอเทมในคลังเก็บของ 100 ชิ้นล่าสุด (ใช้ User ID)'
              },
              {
                path: '/api/equipped/:id',
                urlPath: '/api/equipped/<user_id>',
                desc: 'ดึงข้อมูลไอเทมและอุปกรณ์ที่ตัวละครกำลังสวมใส่อยู่ปัจจุบัน (ใช้ User ID)'
              },
              {
                path: '/api/limiteds/:id',
                urlPath: '/api/limiteds/<user_id>',
                desc: 'ดึงข้อมูลไอเทมของสะสมหายาก (Limited Collectibles) ที่ผู้เล่นครอบครอง (ใช้ User ID)'
              }
            ]).map((ep) => {
              const fullUrl = `https://roblox-information.vercel.app${ep.urlPath}`;
              const key = 'rblx_live_9f4c2a8e1b7d3065a9c4e2f81d3b7a60';
              const snippets: Record<typeof codeLang, string> = {
                curl: `curl -H "x-api-key: ${key}" ${fullUrl}`,
                js: `const res = await fetch("${fullUrl}", {\n  headers: { "x-api-key": "${key}" }\n});\nconst data = await res.json();\nconsole.log(data);`,
                python: `import requests\n\nres = requests.get(\n    "${fullUrl}",\n    headers={"x-api-key": "${key}"}\n)\nprint(res.json())`,
                php: `<?php\n$ch = curl_init("${fullUrl}");\ncurl_setopt($ch, CURLOPT_HTTPHEADER, ["x-api-key: ${key}"]);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`,
                go: `req, _ := http.NewRequest("GET", "${fullUrl}", nil)\nreq.Header.Set("x-api-key", "${key}")\nresp, _ := http.DefaultClient.Do(req)\ndefer resp.Body.Close()`
              };
              const snippet = snippets[codeLang];
              const langLabel = { curl: 'cURL', js: 'JavaScript (fetch)', python: 'Python (requests)', php: 'PHP (cURL)', go: 'Go (net/http)' }[codeLang];

              return (
                <div key={ep.path} className="endpoint-card">
                  <div className="endpoint-header">
                    <span className="method-badge">GET</span>
                    <code className="endpoint-path">{ep.path}</code>
                  </div>
                  <p>{ep.desc}</p>
                  <div className="curl-preview-header">
                    <span>{langLabel}</span>
                    <CopyButton text={snippet} />
                  </div>
                  <pre><code>{snippet}</code></pre>
                </div>
              );
            })}
          </div>

        </div>
      ) : (
        <>
          <form className="search-section" onSubmit={handleSearch}>
        <div className="search-input-wrapper">
          <input
            type="text"
            className={`search-input ${error ? 'input-error' : ''}`}
            placeholder="Enter username..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (error) setError(null); // Clear error on typing
            }}
            autoFocus
          />
          <Search size={20} className="search-icon-absolute" />
        </div>
        <button type="submit" className="search-button" disabled={loading}>
          {loading ? <span className="spinner" style={{width: '20px', height: '20px', borderWidth: '2px'}} /> : 'Search'}
        </button>
      </form>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {loading && !error && (
        <div className="loading-container">
          <div className="spinner"></div>
          <p className="loader-text">Retrieving player data...</p>
        </div>
      )}

      {!loading && !userData && !error && (
        <div className="empty-state">
          <h3>No profile selected</h3>
          <p>Enter a exact Roblox username in the search bar above to view their details.</p>
        </div>
      )}

      {!loading && userData && userStats && (
        <div className="profile-card">
          <div className="profile-header">
            <div className="avatar-container">
              <img 
                src={avatarUrl || 'https://tr.rbxcdn.com/38c6edcb50633730ff4cf39ac8859840/420/420/AvatarHeadshot/Png'} 
                alt={`${userData.displayName} avatar`} 
                className="avatar" 
              />
              {userData.hasVerifiedBadge && (
                <div className="verified-badge" title="Verified Badge">
                  <ShieldCheck size={14} />
                </div>
              )}
            </div>
            
            <div className="profile-info">
              <h2>
                {userData.displayName}
              </h2>
              <p className="username">@{userData.name} · ID: {userData.id}</p>
              
              <div className={`status-badge ${userData.isBanned ? 'banned' : ''}`}>
                {userData.isBanned ? 'Banned' : 'Active'}
              </div>
            </div>
          </div>

          <div className="stats-grid">
            <div className="stat-block">
              <div className="stat-label"><Users size={14} /> Followers</div>
              <div className="stat-value">{formatNumber(userStats.followers)}</div>
            </div>
            <div className="stat-block">
              <div className="stat-label"><UserPlus size={14} /> Following</div>
              <div className="stat-value">{formatNumber(userStats.followings)}</div>
            </div>
            <div className="stat-block">
              <div className="stat-label"><User size={14} /> Friends</div>
              <div className="stat-value">{formatNumber(userStats.friends)}</div>
            </div>
          </div>

          <div className="tabs-container">
            <button className={`tab-button ${activeTab === 'about' ? 'active' : ''}`} onClick={() => setActiveTab('about')}>About</button>
            {equipped && <button className={`tab-button ${activeTab === 'avatar' ? 'active' : ''}`} onClick={() => setActiveTab('avatar')}>Avatar</button>}
            {inventory && <button className={`tab-button ${activeTab === 'inventory' ? 'active' : ''}`} onClick={() => setActiveTab('inventory')}>Inventory</button>}
            {collectibles && <button className={`tab-button ${activeTab === 'limiteds' ? 'active' : ''}`} onClick={() => setActiveTab('limiteds')}>Limiteds</button>}
          </div>

          <div className="tab-content">
            {activeTab === 'about' && (
              <>
                <div className="detail-section">
                  <h3>About</h3>
                  <p className="description-text">
                    {userData.description || 'No description provided.'}
                  </p>
                </div>

                <div className="detail-section">
                  <h3>Join Date</h3>
                  <p className="join-date">
                    {formatDate(userData.created)}
                  </p>
                </div>
              </>
            )}

            {activeTab === 'limiteds' && collectibles && (
              <div className="detail-section">
                <h3>Owned Limiteds ({collectibles.length})</h3>
                <div className="collectibles-grid">
                  {collectibles.map((item) => (
                    <a 
                      href={`https://www.roblox.com/catalog/${item.assetId}/`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      key={item.assetId} 
                      className="collectible-card"
                    >
                      <div className="collectible-image-wrapper">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} className="collectible-image" />
                        ) : (
                          <div className="collectible-placeholder">No Image</div>
                        )}
                      </div>
                      <div className="collectible-info">
                        <p className="collectible-name" title={item.name}>{item.name}</p>
                        <p className="collectible-price">
                          {item.recentAveragePrice ? `R$ ${formatNumber(item.recentAveragePrice)}` : 'N/A'}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'avatar' && equipped && (
              <div className="detail-section">
                <h3>Currently Equipped ({equipped.length})</h3>
                <div className="collectibles-grid">
                  {equipped.map((item) => (
                    <a 
                      href={`https://www.roblox.com/catalog/${item.assetId}/`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      key={item.assetId} 
                      className="collectible-card"
                    >
                      <div className="collectible-image-wrapper">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} className="collectible-image" />
                        ) : (
                          <div className="collectible-placeholder">No Image</div>
                        )}
                      </div>
                      <div className="collectible-info">
                        <p className="collectible-name" title={item.name}>{item.name}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'inventory' && inventory && (
              <div className="detail-section">
                <h3>Recent Inventory Items ({inventory.length}+)</h3>
                <div className="collectibles-grid">
                  {inventory.map((item) => (
                    <a 
                      href={`https://www.roblox.com/catalog/${item.assetId}/`} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      key={`inv-${item.assetId}`} 
                      className="collectible-card"
                    >
                      <div className="collectible-image-wrapper">
                        {item.imageUrl ? (
                          <img src={item.imageUrl} alt={item.name} className="collectible-image" />
                        ) : (
                          <div className="collectible-placeholder">No Image</div>
                        )}
                      </div>
                      <div className="collectible-info">
                        <p className="collectible-name" title={item.name}>{item.name}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}

export default App;
