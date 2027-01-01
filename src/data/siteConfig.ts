/* Auto-generated site configuration for zpy-mechanics-studio */
import type { MockPaper } from '../types';

export interface SiteConfig {
  appId: string;
  brandTitle: string;
  courseName: string;
  defaultExamDate: string;
  examSchedule: {
    examDate: string;
    examTime: string;
    status: 'projected' | 'official';
    statusNote: string;
    sourceLabel: string;
    sourceUrl: string;
    lastVerified: string;
  };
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
  "examSchedule": {
    "examDate": "2027-05-16",
    "examTime": "08:30–12:00（3.5h 闭卷）",
    "status": "projected",
    "statusNote": "2027 第十六届官方日期尚未公布（预计 2026 年底–2027 年 1 月发布通知），暂按第 13–15 届（5 月中下旬周日 08:30–12:00）规律推算，亦可能落在 2027-05-23。",
    "sourceLabel": "中国力学学会周培源竞赛官网",
    "sourceUrl": "http://zpy.cstam.org.cn/index.aspx",
    "lastVerified": "2026-12-05"
  },
  "examSprintTip": "冲刺阶段建议：主攻第 11–15 届提高题（锁定全国前 5% 门槛）、复盘错题本与 A4 公式速查纸，并熟悉卡西欧 FX-999CN CW 计算器操作。",
  "eyebrowBadge": "第十六届（2027）全国周培源大学生力学竞赛备考工作台",
  "heroLead": "按教育部力学教指委 A 类与全国周培源竞赛组委会参考考纲，全本上线 22 部核心力学教材与名校深水讲义（哈工大/孙训方/刘鸿文/北大刘川/高云峰《力学小问题》/MIT 2.080J 结构力学全本+5套全解/Caltech Golwala 396页/MIT 2.032/剑桥 Tong 习题卷/费曼第1卷/朗道/Goldstein）与第 1–15 届全真真题。",
  "heroDetails": "完整收录本地 168 份核心资料（389.52 MB）：含 22 部完整专业力学与名校深水教材讲义（新增 MIT 2.080J 204页全本与 5 套官方详答、Caltech Golwala 396页经典力学、MIT 2.032 高等动力学、剑桥 David Tong 动力学 4 套官方习题卷，全部支持精确起止页精读提示与正文检索）、官方《考试范围（参考）》、第 1–15 届真题与官方详答。",
  "heroUsageTip": "本页集成 7 张矢量思维导图、6 模块考点蓝图、KaTeX 公式速查表与 168 份可在线阅读资料；按 Ctrl/⌘ K 可秒搜 1,958 条专业教材、名校深水讲义、官方考纲与真题正文。",
  "printHeaderTitle": "全国周培源大学生力学竞赛核心公式速查纸（A4 双栏打印版）",
  "printHeaderSub": "覆盖教育部 A 类理论力学 + 材料力学 + 能量法与实验电测高频公式与避坑要点 · 周培源力学工作台",
  "kpiQuizVal": "120",
  "kpiQuizLabel": "题库总题（60 自动判分）",
  "moduleBadges": {
    "knowledge": "18 卡 · 6 模块",
    "problems": "12 道经典精讲",
    "mockbank": "16 卷 · 120 题",
    "reader": "1,958 单元"
  },
  "moduleDescs": {
    "knowledge": "教育部教指委 A 类考纲提炼、官方解析锚点与旁批注打卡",
    "problems": "第 7–15 届经典大题与实验方案分步推导、审题触发器与满分模板",
    "mockbank": "第 6–15 届全真原卷拆题 + 16 部教材与 MIT/剑桥高阶习题共 2,710 题",
    "reader": "秒搜历届真题、组委会考试范围、《力学与实践》解析与 22 部中外名校深水教材"
  },
  "navTooltips": {
    "framework": "7 张矢量导图、6 模块蓝图与 168 份专业教材/名校讲义/真题资料中心",
    "knowledge": "18 张分模块考纲精读卡片与旁批注打卡",
    "problems": "12 道第 7–15 届经典真题分步精讲与考场模板",
    "mockbank": "16 套卷共 120 题 + 16 部教材与 MIT/剑桥高阶习题共 2,710 题",
    "reader": "跨 1,958 条专业教材、MIT 2.080J/Caltech 深水讲义、组委会考纲与历届真题全文检索"
  },
  "problemsPageSub": "精选第 7–15 届周培源力学竞赛代表性基础题、提高题与实验大纲题共 12 道，支持实战自测、分步精讲与盲测遮挡。",
  "readerPageSub": "跨 22 部专业力学与名校深水教材正文（1234 节）、开源讲义与官方解析（441 页）、官方考纲、历届真题与 MIT/剑桥深水习题（283 页）智能检索。",
  "readerUsageTip": "支持物理力学同义词与缩写（拉氏→拉格朗日、莫尔→莫尔圆/图乘法、虚功→虚位移、欧拉→压杆稳定、电桥→应变电测）与拼音首字母；按 Ctrl/⌘ K 全局直达。",
  "problemSearchPlaceholder": "搜真题（弧边三角、轮对、拉格朗日、莫尔圆、压杆、电桥）…",
  "readerSearchPlaceholder": "输入力学概念、公式或名校讲义（如 科氏加速度、2.080J、屈曲、考试范围、力学小问题、Golwala）…",
  "paletteCorpusHint": "跨 1,958 条提取正文（22 部专业与名校深水教材 · MIT 2.080J/2.032 · Caltech Golwala · 剑桥 Tong · 历届真题）",
  "readerTabLabels": {
    "textbook": "22 部专业与名校深水教材正文",
    "ppt": "开源讲义与官方解析",
    "notesPdf": "官方考纲、历届真题与 MIT/剑桥习题"
  },
  "materialsSub": "全部 168 份本地专业教材、MIT 2.080J 结构力学全本+5套全解、Caltech Golwala 396页、MIT 2.032、剑桥 Tong 动力学官方习题卷、高云峰《力学小问题》、组委会考纲与第 1–15 届真题均支持站内高清翻页与下载。",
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
      "label": "哈工大理论力学(上·8e)",
      "pdfUrl": "materials/textbooks/hit-tm-8e-vol1.pdf",
      "title": "哈工大《理论力学（I·第8版）》全本",
      "subtitle": "448 页完整核心教材（含全文索引）",
      "pages": 448,
      "fileName": "hit-tm-8e-vol1.pdf",
      "docKey": "tb-hit-tm1"
    },
    {
      "label": "孙训方材料力学(上·5e)",
      "pdfUrl": "materials/textbooks/sun-xunfang-mm-5e-vol1.pdf",
      "title": "孙训方《材料力学（I·第5版）》全本",
      "subtitle": "414 页官方命题组核心参考教材",
      "pages": 414,
      "fileName": "sun-xunfang-mm-5e-vol1.pdf",
      "docKey": "tb-sun-mm1"
    },
    {
      "label": "北大刘川《理论力学》",
      "pdfUrl": "materials/textbooks/pku-liu-chuan-tm.pdf",
      "title": "北京大学刘川《理论力学》",
      "subtitle": "141 页 LaTeX 精排分析力学教材",
      "pages": 141,
      "fileName": "pku-liu-chuan-tm.pdf",
      "docKey": "tb-liu-chuan"
    },
    {
      "label": "第14届官方44页评分标准",
      "pdfUrl": "materials/exams/zpy-14th-2023-sol.pdf",
      "title": "第十四届个人赛参考答案及评分标准",
      "subtitle": "44 页西南交大完整官方解答",
      "pages": 44,
      "fileName": "zpy-14th-2023-sol.pdf",
      "docKey": "sol-14th"
    },
    {
      "label": "官方考试范围（参考）",
      "pdfUrl": "materials/official/zpy-exam-scope-ref.pdf",
      "title": "全国周培源大学生力学竞赛考试范围（参考）",
      "subtitle": "竞赛组委会参考大纲（理力/材力基本+专题）",
      "pages": 2,
      "fileName": "zpy-exam-scope-ref.pdf",
      "docKey": "off-exam-scope-ref"
    },
    {
      "label": "高云峰《力学小问题+1-4届》",
      "pdfUrl": "materials/textbooks/gao-yunfeng-mechanics-puzzles-comp.pdf",
      "title": "高云峰等《力学小问题及全国大学生力学竞赛试题》",
      "subtitle": "241 页 · 180 道力学小问题详解 + 1988–2000 第1–4届真题",
      "pages": 241,
      "fileName": "gao-yunfeng-mechanics-puzzles-comp.pdf",
      "docKey": "tb-gao-yunfeng"
    }
  ],
  "compareTables": [
    {
      "title": "理论力学四大方法选型对比",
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
          "$m\\mathbf{a}_C=\\sum\\mathbf{F},\\; J_C\\alpha=\\sum M_C$",
          "直接得出法向反力 $F_N$ 与摩擦力 $F_s$",
          "动点动量矩易漏 $m(\\mathbf{r}_C-\\mathbf{r}_A)\\times\\mathbf{a}_A$"
        ],
        [
          "虚位移原理",
          "多杆/齿轮机构求平衡驱动力或单一反力",
          "$\\sum \\mathbf{F}_i\\cdot\\delta\\mathbf{r}_i = 0$",
          "自动消去全部理想约束内力，一步出结果",
          "忘记解除待求约束并代以主动力"
        ],
        [
          "第二类拉格朗日方程",
          "多自由度动力学、微振动频率、稳定性",
          "$\\frac{\\mathrm{d}}{\\mathrm{d}t}\\frac{\\partial L}{\\partial\\dot q_j}-\\frac{\\partial L}{\\partial q_j}=Q_j$",
          "纯标量求导无矢量分解，直接 $V''(q_0)>0$ 判稳",
          "非定常驱动约束下 $T+V$ 不守恒"
        ],
        [
          "达朗贝尔动静法",
          "高速转子/连杆动反力、冲击惯性力",
          "$\\sum(\\mathbf{F}+\\mathbf{F}_I)=\\mathbf{0},\\;\\sum M=0$",
          "将动力学直接化为静力平衡图形求解",
          "惯性力 $-m\\mathbf{a}_C$ 与力偶 $-J_C\\alpha$ 符号写反"
        ]
      ]
    },
    {
      "title": "材料力学基本变形、组合、压杆稳定与电测公式速查",
      "headers": [
        "变形/专题",
        "核心应力 / 临界公式",
        "变形 / 刚度公式",
        "关键参数与条件",
        "站内已上传核心教材"
      ],
      "rows": [
        [
          "轴向拉压 / 温度",
          "$\\sigma = \\frac{N}{A},\\; \\sigma_T = -E\\alpha\\Delta T$",
          "$\\Delta l = \\frac{NL}{EA}$",
          "小变形「以切代弧」$\\Delta l_i=u\\cos\\theta_i+v\\sin\\theta_i$",
          "孙训方 5e + 刘鸿文 6e 笔记"
        ],
        [
          "圆轴 & 闭口扭转",
          "$\\tau=\\frac{T\\rho}{I_p},\\; \\tau_{\\text{闭}}=\\frac{T}{2A_0 t}$",
          "$\\theta = \\frac{T}{GI_p}$",
          "闭口切缝刚度骤降 $(t/R)^2$ 数量级",
          "孙训方 5e + MIT 2.001"
        ],
        [
          "平面弯曲 & 叠加",
          "$\\sigma=\\frac{My}{I_z},\\; \\tau_{\\text{矩}}=\\frac{3F_S}{2bh}$",
          "$EI w'' = M(x)$",
          "分段叠加别漏前段转角刚体位移 $\\theta_A L_2$",
          "孙训方 5e + 刘鸿文 6e 笔记"
        ],
        [
          "弯扭组合 & 莫尔圆",
          "$M_{r3}=\\sqrt{M^2+T^2},\\; M_{r4}=\\sqrt{M^2+0.75T^2}$",
          "$\\theta = \\frac{1-2\\nu}{E}(\\sigma_1+\\sigma_2+\\sigma_3)$",
          "面内两主应力同号必补 $\\sigma_3=0$ 画三圆",
          "孙训方 5e + 朗道弹性理论"
        ],
        [
          "压杆稳定 & 冲击",
          "$F_{\\text{cr}}=\\frac{\\pi^2 EI}{(\\mu l)^2}\\;(\\lambda\\ge\\lambda_p)$",
          "$K_d = 1+\\sqrt{1+\\frac{2h}{\\Delta_{st}}}$",
          "分平面算柔度取 $\\lambda_{\\max}$；突加 $h=0\\Rightarrow K_d=2$",
          "孙训方 5e + 朗道弹性理论"
        ],
        [
          "应变电测实验",
          "$\\varepsilon_{\\text{读}}=\\varepsilon_1-\\varepsilon_2+\\varepsilon_3-\\varepsilon_4$",
          "$0^\\circ$ 测弯 · $\\pm 45^\\circ$ 测扭",
          "相邻臂相减自动温补消耦，灵敏度 $2\\times / 4\\times$",
          "官方实验大纲 + MIT 2.002"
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
      "displayName": "第15届（2025）个人赛试题（国防科大）"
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
    },
    "hit-tm-8e-vol1.pdf": {
      "pdfUrl": "materials/textbooks/hit-tm-8e-vol1.pdf",
      "totalSlides": 448,
      "displayName": "哈工大《理论力学（I·第8版）》"
    },
    "hit-tm-8e-vol2.pdf": {
      "pdfUrl": "materials/textbooks/hit-tm-8e-vol2.pdf",
      "totalSlides": 210,
      "displayName": "哈工大《理论力学（II·第8版）》"
    },
    "pku-liu-chuan-tm.pdf": {
      "pdfUrl": "materials/textbooks/pku-liu-chuan-tm.pdf",
      "totalSlides": 141,
      "displayName": "北京大学刘川《理论力学》"
    },
    "hit-tm-notes-sols.pdf": {
      "pdfUrl": "materials/textbooks/hit-tm-notes-sols.pdf",
      "totalSlides": 564,
      "displayName": "哈工大《理论力学》学习笔记与题解"
    },
    "sun-xunfang-mm-5e-vol1.pdf": {
      "pdfUrl": "materials/textbooks/sun-xunfang-mm-5e-vol1.pdf",
      "totalSlides": 414,
      "displayName": "孙训方《材料力学（I·第5版）》"
    },
    "sun-xunfang-mm-5e-vol2.pdf": {
      "pdfUrl": "materials/textbooks/sun-xunfang-mm-5e-vol2.pdf",
      "totalSlides": 222,
      "displayName": "孙训方《材料力学（II·第5版）》"
    },
    "liu-hongwen-mm-6e-notes.pdf": {
      "pdfUrl": "materials/textbooks/liu-hongwen-mm-6e-notes.pdf",
      "totalSlides": 914,
      "displayName": "刘鸿文《材料力学（第6版）》笔记与考研题解"
    },
    "landau-vol1-mechanics-cn.pdf": {
      "pdfUrl": "materials/textbooks/landau-vol1-mechanics-cn.pdf",
      "totalSlides": 192,
      "displayName": "朗道《理论物理学教程·第1卷 力学》（中文第5版）"
    },
    "sysu-gao-xian-cm.pdf": {
      "pdfUrl": "materials/textbooks/sysu-gao-xian-cm.pdf",
      "totalSlides": 373,
      "displayName": "中山大学高显《经典力学》"
    },
    "chen-tong-cm-lectures.pdf": {
      "pdfUrl": "materials/textbooks/chen-tong-cm-lectures.pdf",
      "totalSlides": 150,
      "displayName": "陈童《经典力学新讲》"
    },
    "intro-mechanics-latex.pdf": {
      "pdfUrl": "materials/textbooks/intro-mechanics-latex.pdf",
      "totalSlides": 402,
      "displayName": "《力学导论》（LaTeX 精排全本）"
    },
    "goldstein-classical-mechanics.pdf": {
      "pdfUrl": "materials/textbooks/goldstein-classical-mechanics.pdf",
      "totalSlides": 665,
      "displayName": "H. Goldstein《Classical Mechanics》"
    },
    "morin-classical-mechanics.pdf": {
      "pdfUrl": "materials/textbooks/morin-classical-mechanics.pdf",
      "totalSlides": 623,
      "displayName": "David Morin《Classical Mechanics with Problems》"
    },
    "landau-vol7-elasticity-cn.pdf": {
      "pdfUrl": "materials/textbooks/landau-vol7-elasticity-cn.pdf",
      "totalSlides": 231,
      "displayName": "朗道《第7卷 弹性理论》（中文第5版）"
    },
    "timoshenko-elasticity.pdf": {
      "pdfUrl": "materials/textbooks/timoshenko-elasticity.pdf",
      "totalSlides": 678,
      "displayName": "Timoshenko《Theory of Elasticity》"
    },
    "structural-mechanics-guide.pdf": {
      "pdfUrl": "materials/textbooks/structural-mechanics-guide.pdf",
      "totalSlides": 85,
      "displayName": "《结构力学核心知识点与考研精讲》"
    },
    "structural-mechanics-crash.pdf": {
      "pdfUrl": "materials/textbooks/structural-mechanics-crash.pdf",
      "totalSlides": 111,
      "displayName": "《结构力学速成与超静定专题》"
    },
    "structural-statics-formulas.pdf": {
      "pdfUrl": "materials/textbooks/structural-statics-formulas.pdf",
      "totalSlides": 43,
      "displayName": "《结构静力学与图乘法核心公式手册》"
    },
    "gao-yunfeng-mechanics-puzzles-comp.pdf": {
      "pdfUrl": "materials/textbooks/gao-yunfeng-mechanics-puzzles-comp.pdf",
      "totalSlides": 241,
      "displayName": "高云峰等《力学小问题及全国大学生力学竞赛试题》"
    },
    "feynman-lectures-vol1.pdf": {
      "pdfUrl": "materials/textbooks/feynman-lectures-vol1.pdf",
      "totalSlides": 968,
      "displayName": "Feynman《物理学讲义 第1卷：力学、辐射与热》"
    },
    "zpy-exam-scope-ref.pdf": {
      "pdfUrl": "materials/official/zpy-exam-scope-ref.pdf",
      "totalSlides": 2,
      "displayName": "全国周培源大学生力学竞赛考试范围（参考）"
    },
    "zpy-10th-2015-rubric-detailed.pdf": {
      "pdfUrl": "materials/exams/zpy-10th-2015-rubric-detailed.pdf",
      "totalSlides": 17,
      "displayName": "第十届全国周培源个人赛详细参考解答及评分标准（彩色标分版）"
    },
    "mit-2080j-structural-mechanics.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-structural-mechanics.pdf",
      "totalSlides": 204,
      "displayName": "MIT 2.080J · Prof. Tomasz Wierzbicki《Structura"
    },
    "caltech-golwala-ph106ab-cm.pdf": {
      "pdfUrl": "materials/uni-deep/caltech-golwala-ph106ab-cm.pdf",
      "totalSlides": 396,
      "displayName": "Caltech Ph106ab · Prof. Sunil Golwala《Classica"
    },
    "mit-2032-session01.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session01.pdf",
      "totalSlides": 4,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 1 Lectur"
    },
    "mit-2032-session02.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session02.pdf",
      "totalSlides": 2,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 2 Lectur"
    },
    "mit-2032-session03.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session03.pdf",
      "totalSlides": 2,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 3 Lectur"
    },
    "mit-2032-session04.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session04.pdf",
      "totalSlides": 4,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 4 Lectur"
    },
    "mit-2032-session05.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session05.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 5 Lectur"
    },
    "mit-2032-session06.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session06.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 6 Lectur"
    },
    "mit-2032-session07.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session07.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 7 Lectur"
    },
    "mit-2032-session08.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session08.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 8 Lectur"
    },
    "mit-2032-session09.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session09.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 9 Lectur"
    },
    "mit-2032-session10.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2032-session10.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.032 Advanced Dynamics · Session 10 Lectu"
    },
    "mit-2080j-ps1-sol.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps1-sol.pdf",
      "totalSlides": 16,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps2-sol.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps2-sol.pdf",
      "totalSlides": 22,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps3-sol.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps3-sol.pdf",
      "totalSlides": 10,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps4-sol.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps4-sol.pdf",
      "totalSlides": 22,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps5-sol.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps5-sol.pdf",
      "totalSlides": 11,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps1.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps1.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps2.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps2.pdf",
      "totalSlides": 5,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps3.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps3.pdf",
      "totalSlides": 2,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps4.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps4.pdf",
      "totalSlides": 4,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "mit-2080j-ps5.pdf": {
      "pdfUrl": "materials/uni-deep/mit-2080j-ps5.pdf",
      "totalSlides": 3,
      "displayName": "MIT 2.080J Structural Mechanics · Problem Set "
    },
    "tong-dynamics-sheet1.pdf": {
      "pdfUrl": "materials/uni-deep/tong-dynamics-sheet1.pdf",
      "totalSlides": 3,
      "displayName": "Cambridge David Tong《Classical Dynamics》官方习题卷 "
    },
    "tong-dynamics-sheet2.pdf": {
      "pdfUrl": "materials/uni-deep/tong-dynamics-sheet2.pdf",
      "totalSlides": 4,
      "displayName": "Cambridge David Tong《Classical Dynamics》官方习题卷 "
    },
    "tong-dynamics-sheet3.pdf": {
      "pdfUrl": "materials/uni-deep/tong-dynamics-sheet3.pdf",
      "totalSlides": 3,
      "displayName": "Cambridge David Tong《Classical Dynamics》官方习题卷 "
    },
    "tong-dynamics-sheet4.pdf": {
      "pdfUrl": "materials/uni-deep/tong-dynamics-sheet4.pdf",
      "totalSlides": 3,
      "displayName": "Cambridge David Tong《Classical Dynamics》官方习题卷 "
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
  examSchedule: {
    ...RAW.examSchedule,
    status: RAW.examSchedule.status as 'projected' | 'official',
  },
  classifyPaperGroup(p: MockPaper) {
    if (p.title.includes('专项速测') || p.title.includes('自动判分')) {
      return '6 大模块概念公式速测（自动判分）';
    }
    return '历届全真个人赛试卷';
  },
};
