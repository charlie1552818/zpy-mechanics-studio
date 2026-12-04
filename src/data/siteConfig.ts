/* Auto-generated site configuration for zpy-mechanics-studio */
import type { MockPaper } from '../types';

export interface SiteConfig {
  appId: string;
  brandTitle: string;
  courseName: string;
  defaultExamDate: string;
  examSprintTip: string;
  eyebrowBadge: string;
  heroLead: string;
  heroDetails: string;
  heroUsageTip: string;
  printHeaderTitle: string;
  printHeaderSub: string;
  kpiQuizVal: string;
  kpiQuizLabel: string;
  moduleBadges: { knowledge: string; problems: string; mockbank: string; reader: string };
  moduleDescs: { knowledge: string; problems: string; mockbank: string; reader: string };
  navTooltips: { framework: string; knowledge: string; problems: string; mockbank: string; reader: string };
  problemsPageSub: string;
  readerPageSub: string;
  readerUsageTip: string;
  problemSearchPlaceholder: string;
  readerSearchPlaceholder: string;
  paletteCorpusHint: string;
  readerTabLabels: { textbook: string; ppt: string; notesPdf: string };
  materialsSub: string;
  cheatSheetTitle: string;
  cheatSheetSub: string;
  mindMaps: Array<{ id: string; label: string; file: string; chapterId: string; caption: string }>;
  quickStartPapers: Array<{ paperId: number; badge: string; tone: string; title: string; meta: string }>;
  quickResources: Array<{ label: string; pdfUrl: string; title: string; subtitle: string; pages: number; fileName: string; docKey: string }>;
  compareTables: Array<{ title: string; headers: string[]; rows: string[][] }>;
  hotKeywords: string[];
  synonymMap: Record<string, string[]>;
  shortShorthandKeys?: string[];
  pinyinInitials: Record<string, string[]>;
  paperGroupOrder: string[];
  classifyPaperGroup: (p: MockPaper) => string;
  staticPaperShortcuts: Array<{ id: number; title: string }>;
  pptPdfMap: Record<string, { pdfUrl: string; totalSlides: number; displayName: string }>;
  chapterToDeck: Record<string, string>;
}

const RAW = {
  "appId": "zpy-mechanics-studio",
  "brandTitle": "周培源力学工作台",
  "courseName": "全国周培源大学生力学竞赛",
  "defaultExamDate": "2027-05-16",
  "examSprintTip": "冲刺阶段建议：主攻第 11–15 届提高题（锁定全国前 5% 门槛）、复盘错题本与 A4 公式速查纸，并熟悉卡西欧 FX-999CN CW 计算器操作。",
  "eyebrowBadge": "第十六届（2027）全国周培源大学生力学竞赛备考工作台",
  "heroLead": "按中国力学学会官方通知与教育部 A 类教学基本要求，一站汇聚第 1–15 届真题与解答、9 篇《力学与实践》官方解析、12 张官方截图及 MIT 开源力学与实验讲义。",
  "heroDetails": "完整整合本地 120 份公开资料（71.63 MB）：含中国力学学会第 15 届正式通知与基础力学实验竞赛大纲、教育部教指委理论力学/材料力学 A 类基本要求截图、第 1–15 届历届个人赛原卷与 44 页/42 页官方评分标准、9 篇《力学与实践》官方命题解析与 2026 非线性/GT-Mech 专题，以及 MIT 2.001/2.002/2.003SC 开源力学与实验电测讲义和剑桥 David Tong 经典力学（商业版权教材已按章节与本地路径完整建档索引，不违规上传公开库）。",
  "heroUsageTip": "本页集成 7 张无损矢量思维导图、6 大模块考点蓝图、核心公式速查表与 120 份可在线翻页资料；按 Ctrl/⌘ K 可跨 912 条提取文本全局检索。",
  "printHeaderTitle": "全国周培源大学生力学竞赛核心公式速查纸（A4 双栏打印版）",
  "printHeaderSub": "覆盖教育部 A 类理论力学 + 材料力学 + 能量法与实验电测高频公式与避坑要点 · 周培源力学工作台",
  "kpiQuizVal": "123",
  "kpiQuizLabel": "题库总题（60 自动判分）",
  "moduleBadges": {
    "knowledge": "18 卡 · 6 模块",
    "problems": "12 道经典精讲",
    "mockbank": "16 卷 · 123 题",
    "reader": "912 单元"
  },
  "moduleDescs": {
    "knowledge": "教育部教指委 A 类考纲提炼、官方解析锚点与旁批注打卡",
    "problems": "第 7–15 届经典大题与实验方案分步推导、审题触发器与满分模板",
    "mockbank": "第 6–15 届全真原卷拆题 + 6 模块自动判分概念速测与错题复习",
    "reader": "秒搜历届真题与官方详答、《力学与实践》解析与 MIT 开源实验讲义"
  },
  "navTooltips": {
    "framework": "7 张矢量思维导图、6 模块考纲蓝图与 120 份官方/开源资料中心",
    "knowledge": "18 张分模块考纲精读卡片与旁批注打卡",
    "problems": "12 道第 7–15 届经典真题分步精讲与考场模板",
    "mockbank": "16 套卷共 123 题（历届全真 + 自动判分速测）",
    "reader": "跨 912 条真题、官方解析、备赛计划与 MIT 开源讲义全文智能检索"
  },
  "problemsPageSub": "精选第 7–15 届周培源力学竞赛代表性基础题、提高题与实验大纲题共 12 道，支持实战自测、分步精讲与盲测遮挡。",
  "readerPageSub": "跨备赛总纲与书库索引、441 页开源讲义/官方解析、258 页历届真题与官方详答 PDF 智能检索。",
  "readerUsageTip": "支持物理力学同义词与缩写（拉氏→拉格朗日、莫尔→莫尔圆/图乘法、虚功→虚位移、欧拉→压杆稳定、电桥→应变电测）与拼音首字母；按 Ctrl/⌘ K 全局直达。",
  "problemSearchPlaceholder": "搜真题（弧边三角、轮对、拉格朗日、莫尔圆、压杆、电桥）…",
  "readerSearchPlaceholder": "输入力学概念、公式或届次（如 科氏加速度、拉格朗日、欧拉临界力、布雷特、应变电桥、第十五届）…",
  "paletteCorpusHint": "跨 912 条提取正文（真题详答 · 力学与实践 · MIT 开源讲义 · 官方大纲）",
  "readerTabLabels": {
    "textbook": "官方指导与计划索引",
    "ppt": "开源讲义与官方解析",
    "notesPdf": "历届真题与官方详答 PDF"
  },
  "materialsSub": "所有官方截图、红头通知、实验大纲、1–15 届真题解答、9 篇《力学与实践》论文及 MIT 开源力学与实验 PDF 均支持站内高清翻页与下载。",
  "cheatSheetTitle": "周培源考前 3 分钟核心速查表",
  "cheatSheetSub": "理论力学方法选型矩阵 + 材料力学四大变形/组合/稳定/电测公式总览（支持 A4 打印）。",
  "mindMaps": [
    {
      "id": "overview",
      "label": "竞赛全景总纲",
      "file": "overview-mindmap.svg",
      "chapterId": "all",
      "caption": "全国周培源大学生力学竞赛 6 大核心模块全景图谱（教育部 A 类基本要求 + 实验大纲）"
    },
    {
      "id": "ch1",
      "label": "1. 静力学平衡",
      "file": "ch1-mindmap.svg",
      "chapterId": "ch1",
      "caption": "模块 1：力系简化、多跨组合梁与零杆、摩擦锥自锁与临界翻倾"
    },
    {
      "id": "ch2",
      "label": "2. 运动学复合",
      "file": "ch2-mindmap.svg",
      "chapterId": "ch2",
      "caption": "模块 2：科氏加速度定向、平面运动瞬心法、纯滚动与空间轮对"
    },
    {
      "id": "ch3",
      "label": "3. 动力分析力学",
      "file": "ch3-mindmap.svg",
      "chapterId": "ch3",
      "caption": "模块 3：三大普遍定理、达朗贝尔与碰撞、虚位移/拉格朗日与微振动稳定性"
    },
    {
      "id": "ch4",
      "label": "4. 材料基本变形",
      "file": "ch4-mindmap.svg",
      "chapterId": "ch4",
      "caption": "模块 4：拉压超静定、圆轴/薄壁扭转、剪力弯矩图与挠曲线叠加法"
    },
    {
      "id": "ch5",
      "label": "5. 强度组合稳定",
      "file": "ch5-mindmap.svg",
      "chapterId": "ch5",
      "caption": "模块 5：莫尔圆、四大强度理论、弯扭组合、欧拉压杆与几何非线性"
    },
    {
      "id": "ch6",
      "label": "6. 能量实验团赛",
      "file": "ch6-mindmap.svg",
      "chapterId": "ch6",
      "caption": "模块 6：卡氏定理、图乘法对称降阶、冲击动荷系数与应变电测电桥"
    }
  ],
  "quickStartPapers": [
    {
      "paperId": 1,
      "badge": "最新真题",
      "tone": "accent",
      "title": "第15届（2025·国防科大）个人赛",
      "meta": "全真原卷拆题 · 满分120分 · 3.5h"
    },
    {
      "paperId": 2,
      "badge": "含44页详答",
      "tone": "accent",
      "title": "第14届（2023·西南交大）个人赛",
      "meta": "含官方评分标准 + 理论/材料双解析"
    },
    {
      "paperId": 3,
      "badge": "含42页详答",
      "tone": "success",
      "title": "第13届（2021·南航）个人赛",
      "meta": "含官方详细解答 + 清华高云峰点评"
    },
    {
      "paperId": 13,
      "badge": "自动判分",
      "tone": "success",
      "title": "模块3 动力学与分析力学速测",
      "meta": "10题即时判分 · 冲刺提高题前5%"
    }
  ],
  "quickResources": [
    {
      "label": "第15届官方正式通知",
      "pdfUrl": "materials/official/zpy-15th-notice.pdf",
      "title": "力学函〔2024〕10号 · 第十五届竞赛正式通知",
      "subtitle": "官方赛制与计算器规定（6页）",
      "pages": 6,
      "fileName": "力学函2024-10号_第十五届通知.pdf",
      "docKey": "off-notice-15th"
    },
    {
      "label": "官方基础力学实验大纲",
      "pdfUrl": "materials/official/zpy-15th-team-exp-syllabus.pdf",
      "title": "基础力学实验团体赛通知（含官方实验大纲）",
      "subtitle": "5页 · 应变电测与评分权重",
      "pages": 5,
      "fileName": "第十五届基础力学实验大纲.pdf",
      "docKey": "off-team-exp"
    },
    {
      "label": "第14届官方44页评分标准",
      "pdfUrl": "materials/exams/zpy-14th-2023-sol.pdf",
      "title": "第十四届个人赛参考答案及评分标准",
      "subtitle": "44页西南交大完整官方解答",
      "pages": 44,
      "fileName": "zpy-14th-2023-sol.pdf",
      "docKey": "sol-14th"
    },
    {
      "label": "2027 备赛逐日总计划",
      "pdfUrl": "materials/guides/zpy-2027-daily-plan.pdf",
      "title": "周培源力学 2027 备赛逐日总计划",
      "subtitle": "个人每日复习任务表",
      "pages": 25,
      "fileName": "Zhou_Peiyuan_Mechanics_2027_Prep_Daily_Plan.pdf",
      "docKey": "zpy-daily-plan"
    }
  ],
  "compareTables": [
    {
      "title": "理论力学三大方法选型对比",
      "headers": [
        "分析方法",
        "适用核心题型",
        "核心方程",
        "主要优势",
        "考场高频陷阱"
      ],
      "rows": [
        [
          "牛顿-欧拉 / 普遍定理",
          "求单个支座反力、分离临界、碰撞冲量",
          "ma_C=∑F, J_C α=∑M_C",
          "直接得出约束反力 N 与摩擦力 F_s",
          "动点动量矩易漏 m(r_C-r_A)×a_A"
        ],
        [
          "虚位移原理",
          "复杂多杆/齿轮机构求平衡力或单一未知反力",
          "∑ F_i · δr_i = 0",
          "自动消去全部理想约束内力，一步出结果",
          "忘记把待求约束解除代以主动力"
        ],
        [
          "第二类拉格朗日方程",
          "多自由度动力学方程、微振动频率、平衡稳定性",
          "d/dt(∂L/∂q̇) - ∂L/∂q = Q_j",
          "标量求导无矢量分解烦恼，直接线性化判稳",
          "非定常约束下 T+V 不守恒，须看雅可比积分"
        ],
        [
          "达朗贝尔动静法",
          "高速转子/连杆动约束反力、冲击惯性力",
          "∑(F + F_I) = 0, ∑M = 0",
          "将动力学转化为静力学平衡图形分析",
          "惯性力 -ma_C 与惯性力偶 -J_C α 符号写反"
        ]
      ]
    },
    {
      "title": "材料力学基本变形、组合、稳定与实验电测速查",
      "headers": [
        "变形/专题",
        "核心应力/临界公式",
        "变形/刚度公式",
        "关键参数与条件",
        "本地首选参考书"
      ],
      "rows": [
        [
          "轴向拉压 / 温度",
          "σ = N/A · σ_T = -EαΔT",
          "Δl = NL/(EA)",
          "节点小变形「以切代弧」几何协调",
          "孙训方第6版 / 刘鸿文第6版"
        ],
        [
          "圆轴 & 闭口扭转",
          "τ = Tρ/I_p · τ_闭 = T/(2A_0 t)",
          "θ = T/(GI_p)",
          "空心圆轴更省料；闭口切缝刚度骤降",
          "孙训方第6版 + MIT 2.001"
        ],
        [
          "平面弯曲 & 叠加",
          "σ = My/I_z · τ_矩 = 3Q/(2bh)",
          "EIw'' = M(x)",
          "叠加别漏前段转角刚体位移 θ_A L_2",
          "孙训方第6版 + 第14届考核要点"
        ],
        [
          "弯扭组合 & 莫尔圆",
          "M_r3=√(M²+T²), M_r4=√(M²+0.75T²)",
          "θ_体 = (1-2ν)(∑σ)/E",
          "两主应力同号必补 σ_3=0 算空间 τ_max",
          "孙训方第6版 + 2026非线性专题"
        ],
        [
          "压杆稳定 & 冲击",
          "F_cr = π²EI/(μl)² · λ≥λ_p",
          "K_d = 1+√(1+2h/Δ_st)",
          "分平面算柔度取 λ_max；突加 h=0 得 K_d=2",
          "孙训方第6版 + MIT 2.002"
        ],
        [
          "应变电测实验",
          "ε_读 = ε_1 - ε_2 + ε_3 - ε_4",
          "0° 测弯 · ±45° 测扭",
          "相邻臂相减自动温补并消耦，放大 2/4 倍",
          "官方实验大纲 + MIT 2.002 Labs"
        ]
      ]
    }
  ],
  "hotKeywords": [
    "科氏加速度",
    "瞬心",
    "拉格朗日",
    "虚位移",
    "动量矩",
    "碰撞",
    "恢复系数",
    "弯矩",
    "超静定",
    "布雷特",
    "莫尔圆",
    "强度理论",
    "欧拉",
    "压杆",
    "卡氏定理",
    "图乘法",
    "动荷系数",
    "应变电桥"
  ],
  "synonymMap": {
    "拉氏": [
      "拉格朗日",
      "lagrange"
    ],
    "虚功": [
      "虚位移",
      "虚位移原理"
    ],
    "莫尔": [
      "莫尔圆",
      "莫尔积分",
      "图乘法"
    ],
    "卡氏": [
      "卡氏定理",
      "卡氏第二定理",
      "应变能"
    ],
    "欧拉": [
      "欧拉公式",
      "临界力",
      "压杆稳定",
      "屈曲"
    ],
    "电桥": [
      "应变电测",
      "电阻应变",
      "惠斯通",
      "半桥",
      "全桥"
    ],
    "科氏": [
      "科氏加速度",
      "科里奥利",
      "coriolis"
    ],
    "达朗贝尔": [
      "动静法",
      "惯性力"
    ],
    "布雷特": [
      "薄壁闭口",
      "闭口截面",
      "扭转"
    ],
    "弯扭": [
      "组合变形",
      "相当弯矩",
      "强度理论"
    ],
    "冲击": [
      "动荷系数",
      "动载荷"
    ],
    "非线": [
      "非线性",
      "大挠度",
      "elastica"
    ]
  },
  "pinyinInitials": {
    "lglr": [
      "拉格朗日"
    ],
    "xwy": [
      "虚位移"
    ],
    "ksjsd": [
      "科氏加速度"
    ],
    "mey": [
      "莫尔圆"
    ],
    "ygwd": [
      "压杆稳定"
    ],
    "dhxs": [
      "动荷系数"
    ],
    "ybdc": [
      "应变电测"
    ],
    "cjd": [
      "超静定"
    ],
    "zhbx": [
      "组合变形"
    ],
    "qdyl": [
      "强度理论"
    ]
  },
  "paperGroupOrder": [
    "历届全真个人赛试卷",
    "6 大模块概念公式速测（自动判分）"
  ],
  "staticPaperShortcuts": [
    {
      "id": 1,
      "title": "第十五届（2025·国防科技大学）全国周培源个人赛真题"
    },
    {
      "id": 2,
      "title": "第十四届（2023·西南交通大学）全国周培源个人赛真题（含官方评分标准）"
    },
    {
      "id": 3,
      "title": "第十三届（2021·南京航空航天大学）全国周培源个人赛真题（含42页官方详答）"
    },
    {
      "id": 4,
      "title": "第十二届（2019·清华大学）全国周培源个人赛真题"
    },
    {
      "id": 5,
      "title": "第十一届（2017·湖南大学）全国周培源个人赛真题（含官方参考答案）"
    },
    {
      "id": 6,
      "title": "第十届（2015）全国周培源个人赛真题与评分标准"
    },
    {
      "id": 7,
      "title": "第九届（2013）全国周培源个人赛真题（含官方答案）"
    },
    {
      "id": 8,
      "title": "第八届（2011·清华大学）全国周培源个人赛真题（含12页官方详答）"
    },
    {
      "id": 9,
      "title": "第七届（2009·西北工业大学）全国周培源个人赛真题（含官方答案）"
    },
    {
      "id": 10,
      "title": "第六届（2007·清华大学）全国周培源个人赛真题"
    },
    {
      "id": 11,
      "title": "模块 1 专项速测 · 静力学与摩擦平衡（10题自动判分）"
    },
    {
      "id": 12,
      "title": "模块 2 专项速测 · 运动学与复合运动（10题自动判分）"
    }
  ],
  "pptPdfMap": {
    "lxsj-15th-exam.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-15th-exam.pdf",
      "totalSlides": 3,
      "displayName": "第15届（2025）个人赛试题（国防科大·力"
    },
    "lxsj-15th-nudt-reform.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-15th-nudt-reform.pdf",
      "totalSlides": 7,
      "displayName": "国防科大命题组：赛教融合的基础力学教学改革与"
    },
    "lxsj-15th-gtmech.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-15th-gtmech.pdf",
      "totalSlides": 10,
      "displayName": "清华 GT-Mech 求解第15届周培源理论"
    },
    "lxsj-15th-orbit-champ.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-15th-orbit-champ.pdf",
      "totalSlides": 7,
      "displayName": "第15届空间轨道设计团体赛清华冠军解法（20"
    },
    "lxsj-14th-tm-points.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-14th-tm-points.pdf",
      "totalSlides": 5,
      "displayName": "第14届个人赛理论力学试题考核要点（西南交大"
    },
    "lxsj-14th-mm-points.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-14th-mm-points.pdf",
      "totalSlides": 6,
      "displayName": "第14届个人赛材料力学试题考核要点（西南交大"
    },
    "lxsj-14th-team-review.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-14th-team-review.pdf",
      "totalSlides": 8,
      "displayName": "第14届「理论设计与操作」团体赛介绍与赛题评"
    },
    "lxsj-2026-nonlinear-mm.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-2026-nonlinear-mm.pdf",
      "totalSlides": 4,
      "displayName": "北航王奇志：材料力学中的非线性问题探讨（基于"
    },
    "lxsj-13th-commentary.pdf": {
      "pdfUrl": "materials/lxsj/lxsj-13th-commentary.pdf",
      "totalSlides": 9,
      "displayName": "第13届个人赛试题点评（清华 高云峰、庄茁）"
    },
    "David_Tong_Classical_Dynamics.pdf": {
      "pdfUrl": "materials/mit-ocw/David_Tong_Classical_Dynamics.pdf",
      "totalSlides": 139,
      "displayName": "David Tong 经典力学"
    },
    "mit2001-lec-01-lec1.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-01-lec1.pdf",
      "totalSlides": 5,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-02-lec10.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-02-lec10.pdf",
      "totalSlides": 6,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-03-lec11.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-03-lec11.pdf",
      "totalSlides": 4,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-04-lec12.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-04-lec12.pdf",
      "totalSlides": 9,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-05-lec13.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-05-lec13.pdf",
      "totalSlides": 9,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-06-lec14.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-06-lec14.pdf",
      "totalSlides": 9,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-07-lec15.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-07-lec15.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-08-lec16.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-08-lec16.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-09-lec17.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-09-lec17.pdf",
      "totalSlides": 6,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-10-lec18.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-10-lec18.pdf",
      "totalSlides": 5,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-11-lec19.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-11-lec19.pdf",
      "totalSlides": 8,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec1"
    },
    "mit2001-lec-12-lec2.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-12-lec2.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-13-lec20.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-13-lec20.pdf",
      "totalSlides": 10,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-14-lec21.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-14-lec21.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-15-lec22.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-15-lec22.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-16-lec23.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-16-lec23.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-17-lec24.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-17-lec24.pdf",
      "totalSlides": 8,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-18-lec25.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-18-lec25.pdf",
      "totalSlides": 6,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec2"
    },
    "mit2001-lec-19-lec3.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-19-lec3.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec3"
    },
    "mit2001-lec-20-lec4.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-20-lec4.pdf",
      "totalSlides": 8,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec4"
    },
    "mit2001-lec-21-lec5.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-21-lec5.pdf",
      "totalSlides": 8,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec5"
    },
    "mit2001-lec-22-lec6.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-22-lec6.pdf",
      "totalSlides": 11,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec6"
    },
    "mit2001-lec-23-lec7.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-23-lec7.pdf",
      "totalSlides": 10,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec7"
    },
    "mit2001-lec-24-lec8.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-24-lec8.pdf",
      "totalSlides": 7,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec8"
    },
    "mit2001-lec-25-lec9.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2001-lec-25-lec9.pdf",
      "totalSlides": 6,
      "displayName": "MIT 2.001 材料力学 I 讲义 · lec9"
    },
    "mit2002-lab-01-2002_lab_sheet.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-01-2002_lab_sheet.pdf",
      "totalSlides": 16,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · 20"
    },
    "mit2002-lab-02-frac_lab_s04.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-02-frac_lab_s04.pdf",
      "totalSlides": 13,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · fr"
    },
    "mit2002-lab-03-lab5_s04_1045new.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-03-lab5_s04_1045new.pdf",
      "totalSlides": 17,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lab-04-lab_1.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-04-lab_1.pdf",
      "totalSlides": 14,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lab-05-lab_1_s04.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-05-lab_1_s04.pdf",
      "totalSlides": 15,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lab-06-lab_4_s04.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-06-lab_4_s04.pdf",
      "totalSlides": 19,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lab-07-lab_projects_2.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-07-lab_projects_2.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lab-08-labpolicies.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lab-08-labpolicies.pdf",
      "totalSlides": 4,
      "displayName": "MIT 2.002 基础力学实验与应变电测 · la"
    },
    "mit2002-lec-01-lec10.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-01-lec10.pdf",
      "totalSlides": 36,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-02-lec11.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-02-lec11.pdf",
      "totalSlides": 8,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-03-lec14.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-03-lec14.pdf",
      "totalSlides": 13,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-04-lec14a.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-04-lec14a.pdf",
      "totalSlides": 16,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-05-lec14b.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-05-lec14b.pdf",
      "totalSlides": 22,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-06-lec15.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-06-lec15.pdf",
      "totalSlides": 27,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-07-lec18.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-07-lec18.pdf",
      "totalSlides": 61,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-08-lec19_notes.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-08-lec19_notes.pdf",
      "totalSlides": 2,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-09-lec2.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-09-lec2.pdf",
      "totalSlides": 16,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-10-lec20_notes.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-10-lec20_notes.pdf",
      "totalSlides": 15,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-11-lec21_notes.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-11-lec21_notes.pdf",
      "totalSlides": 37,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-12-lec2a.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-12-lec2a.pdf",
      "totalSlides": 43,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-13-lec4.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-13-lec4.pdf",
      "totalSlides": 40,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-14-lec5.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-14-lec5.pdf",
      "totalSlides": 15,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-15-lec7.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-15-lec7.pdf",
      "totalSlides": 22,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    },
    "mit2002-lec-16-lec8.pdf": {
      "pdfUrl": "materials/mit-ocw/mit2002-lec-16-lec8.pdf",
      "totalSlides": 44,
      "displayName": "MIT 2.002 材料力学 II 讲义 · lec"
    }
  },
  "chapterToDeck": {
    "ch1": "lxsj-14th-tm-points.pdf",
    "ch2": "lxsj-15th-exam.pdf",
    "ch3": "David_Tong_Classical_Dynamics.pdf",
    "ch4": "lxsj-14th-mm-points.pdf",
    "ch5": "lxsj-2026-nonlinear-mm.pdf",
    "ch6": "lxsj-14th-team-review.pdf"
  }
};

export const SITE_CONFIG: SiteConfig = {
  ...RAW,
  classifyPaperGroup(p: MockPaper) {
    if (p.title.includes('专项速测') || p.title.includes('自动判分')) {
      return '6 大模块概念公式速测（自动判分）';
    }
    return '历届全真个人赛试卷';
  },
};
