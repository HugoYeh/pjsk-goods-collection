/* 團體與角色。顏色為各角色的代表色近似值，用來畫沒有照片時的示意圖。 */
const UNITS = [
  { id: 'ln', name: 'Leo/need', color: '#4455dd' },
  { id: 'mmj', name: 'MORE MORE JUMP！', color: '#88dd44' },
  { id: 'vbs', name: 'Vivid BAD SQUAD', color: '#ee1166' },
  { id: 'wxs', name: 'Wonderlands×Showtime', color: '#ff9900' },
  { id: 'n25', name: '25時、ナイトコードで。', color: '#884499' },
  { id: 'vs', name: 'VIRTUAL SINGER', color: '#33ccbb' }
];
const CHARS = [
  ['ichika', 'ln', '星乃一歌', '一歌', '#33aaee'], ['saki', 'ln', '天馬咲希', '咲希', '#ffdd44'],
  ['honami', 'ln', '望月穗波', '穗波', '#ee6666'], ['shiho', 'ln', '日野森志步', '志步', '#bbdd22'],
  ['minori', 'mmj', '花里實乃理', '實乃理', '#ffccaa'], ['haruka', 'mmj', '桐谷遙', '遙', '#99ccff'],
  ['airi', 'mmj', '桃井愛莉', '愛莉', '#ffaacc'], ['shizuku', 'mmj', '日野森雫', '雫', '#99eedd'],
  ['kohane', 'vbs', '小豆澤心羽', '心羽', '#ff6699'], ['an', 'vbs', '白石杏', '杏', '#00bbdd'],
  ['akito', 'vbs', '東雲彰人', '彰人', '#ff7722'], ['toya', 'vbs', '青柳冬彌', '冬彌', '#0077dd'],
  ['tsukasa', 'wxs', '天馬司', '司', '#ffbb00'], ['emu', 'wxs', '鳳笑夢', '笑夢', '#ff66bb'],
  ['nene', 'wxs', '草薙寧寧', '寧寧', '#33dd99'], ['rui', 'wxs', '神代類', '類', '#bb88ee'],
  ['kanade', 'n25', '宵崎奏', '奏', '#bb6688'], ['mafuyu', 'n25', '朝比奈真冬', '真冬', '#8888cc'],
  ['ena', 'n25', '東雲繪名', '繪名', '#ccaa88'], ['mizuki', 'n25', '曉山瑞希', '瑞希', '#ddaacc'],
  ['miku', 'vs', '初音未來', '未來', '#33ccbb'], ['rin', 'vs', '鏡音鈴', '鈴', '#ffcc11'],
  ['len', 'vs', '鏡音連', '連', '#ffee11'], ['luka', 'vs', '巡音流歌', '流歌', '#ffbbcc'],
  ['meiko', 'vs', 'MEIKO', 'MEIKO', '#dd4444'], ['kaito', 'vs', 'KAITO', 'KAITO', '#3366cc']
].map(([id, unit, name, short, color]) => ({ id, unit, name, short, color }));
const TYPES = ['徽章', '壓克力立牌', '吊飾', '卡片', '娃娃', '色紙', '貼紙', '壓克力', '拍立得', '其他'];
// 找圖來源的類別代號開頭對應到本站的種類
const SOURCE = 'https://luki-dex.github.io/prsk-good/';
const SOURCE_TYPES = [['ep-', '卡片'], ['wafer', '卡片'], ['glitter', '徽章'], ['square', '徽章'], ['shikishi', '色紙'], ['nobleart', '壓克力'], ['sticker', '貼紙'], ['polar', '拍立得'], ['doll', '娃娃']];
const FACE_CAT = 'doll-neso'; // 還沒換圖時，用趴娃當角色圖
const IN_WAYS = { buy: '購入', gift: '受贈', prize: '抽獎／特典', other: '其他取得' };
const OUT_WAYS = { sell: '售出', gift: '贈送', lost: '遺失／損壞' };
const STATES = { done: '已完成', shipped: '已寄出', paid: '已收款', reserved: '已預訂' };
const CONDS = ['全新未拆', '已拆', '有瑕疵'];
// 各角色的預設卡面（一星），順序同 CHARS：[卡片編號, 卡名]
const CARDS = [[1, 'クールだけど友達想い'], [5, 'いつも明るいムードメーカー'], [9, 'みんなに優しい優等生'], [13, '馴れ合いを嫌う一匹狼'], [17, 'めざせアイドル！'], [21, '国民的アイドルだった少女'], [25, '不屈のアイドル魂'], [29, '美貌の現役アイドル'], [33, '内気な小動物'], [37, 'カリスマシンガー'], [41, '一目置かれる実力者'], [45, 'クラシックの秀才'], [49, 'いつかはスター！'], [53, 'ハイパー★ポジティブ'], [57, '毒舌コミュ障'], [61, 'マイペースな天才演出家'], [65, '音楽に愛された少女'], [69, '『いい子』に見られる優等生'], [73, 'SNS依存な絵描き'], [77, '『カワイイ』にこだわる自由人'], [81, '誰もが知る歌姫'], [89, 'はじける元気！'], [93, 'はじけるパワフル！'], [97, 'クールビューティー'], [101, '赤く駆ける旋律'], [105, '涼やかな青い旋律']];
