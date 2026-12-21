import { SITE_CONFIG } from './siteConfig';
import type { CrossSiteLinkItem, StudioAppId } from '../utils/crossSiteBridge';

// =====================================================================
// Exact, mathematically curated cross-site support links verified 1-to-1
// against all 5 studios' knowledge cards, walkthrough problems, and papers.
// =====================================================================

const ANA: StudioAppId = 'yau-analysis-studio';
const ACM: StudioAppId = 'yau-applied-studio';
const PS: StudioAppId = 'yau-probstat-studio';
const MP: StudioAppId = 'yau-mathphys-studio';
const ZPY: StudioAppId = 'zpy-mechanics-studio';

// Reusable curated targets (verified exact IDs across the 5 studios)
const T = {
  // Analysis & DE
  ana_duffing: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-9',
    targetTitle: '2020 半决赛第 5 题：无阻尼 Duffing 振子 $x\'\'+x+x^3=0$ 全域周期解证明',
    relationBadge: '同型真题演练',
  },
  ana_ode_ham: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch5-2',
    targetTitle: '哈密顿闭轨、Lyapunov 直接法、Poincaré–Bendixson 与 Hopf 分岔',
    relationBadge: '直接定理支撑',
  },
  ana_sl: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch5-3',
    targetTitle: '自伴 Sturm–Liouville 边值、射击法与 Sturm 振荡比较定理',
    relationBadge: '直接定理支撑',
  },
  ana_bch: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch5-1',
    targetTitle: 'Picard–Lindelöf、Gronwall 全局延拓与矩阵指数 BCH / Lie–Trotter',
    relationBadge: '直接定理支撑',
  },
  ana_massera: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-10',
    targetTitle: '2022 半决赛第 6 题：一致 Lipschitz 标量 ODE 全局存在性与周期系 Massera 定理',
    relationBadge: '同型真题演练',
  },
  ana_schrodinger_res: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-4',
    targetTitle: '2024 半决赛第 2 题：薛定谔预解紧扰动算子 $T=I+(-\\Delta+1)^{-1}e^{-|x|^2}$ 可逆性',
    relationBadge: '同型真题演练',
  },
  ana_spectral: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch2-3',
    targetTitle: '紧算子理想、Fredholm 二择一、自伴谱定理与预解式紧性',
    relationBadge: '直接定理支撑',
  },
  ana_hilbert: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch2-2',
    targetTitle: 'Hilbert 空间正交分解、Riesz 表示、弱收敛与震荡平均',
    relationBadge: '直接定理支撑',
  },
  ana_heisenberg: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-6',
    targetTitle: '2023 总决赛个人第 1 题：Schwartz 函数的 Heisenberg 不确定性不等式与高斯极值',
    relationBadge: '同型真题演练',
  },
  ana_schwartz: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch3-3',
    targetTitle: 'Schwartz 空间、Plancherel、Poisson 求和与 Heisenberg 不确定性',
    relationBadge: '直接定理支撑',
  },
  ana_fourier_diag: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-5',
    targetTitle: '2020 半决赛第 2 题：周期函数傅里叶系数诊断、Parseval 与跳点渐近',
    relationBadge: '同型真题演练',
  },
  ana_residue: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch4-2',
    targetTitle: 'Laurent 奇点分类、留数计算、辐角原理与 Rouché 零点计数',
    relationBadge: '计算方法工具',
  },
  ana_harmonic: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch4-3',
    targetTitle: '调和与次调和函数、Hadamard 三圆、Schwarz 引理与 Riemann 映射',
    relationBadge: '直接定理支撑',
  },
  ana_liouville: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-8',
    targetTitle: '2025 半决赛第 3 题：次调和函数 Hadamard 三圆定理与穿孔平面 Liouville 刚性',
    relationBadge: '同型真题演练',
  },
  ana_heat_kernel: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-11',
    targetTitle: '2026 半决赛第 5 题：圆周周期热方程自伴谱、热核基本解与短时高斯估计',
    relationBadge: '同型真题演练',
  },
  ana_pde_wave: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-2',
    targetTitle: '热核无穷速光滑化与波动方程 d\'Alembert 有限传播速度',
    relationBadge: '直接定理支撑',
  },
  ana_pde_max: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-1',
    targetTitle: '特征线、Burgers 激波、调和极值原理与无穷远渐近容量',
    relationBadge: '直接定理支撑',
  },
  ana_distrib: {
    targetSite: ANA,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-3',
    targetTitle: '广义函数、Sobolev 与 Hardy 嵌入、Caccioppoli 截断与变分弱解',
    relationBadge: '直接定理支撑',
  },
  ana_hardy: {
    targetSite: ANA,
    targetKind: 'problem' as const,
    targetId: 'ana-p-12',
    targetTitle: '2025 半决赛第 2 题：$n\\ge 3$ 维 Hardy 不等式与最优常数 $\\frac{4}{(n-2)^2}$ 构造',
    relationBadge: '同型真题演练',
  },

  // Applied & Computational Math
  acm_lse_legendre: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-12',
    targetTitle: '2025 总决赛团体第 2 题：Log-Sum-Exp 凸性、Fenchel-Legendre 负熵共轭与 Softmax 变分',
    relationBadge: '同型真题演练',
  },
  acm_fenchel: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-2',
    targetTitle: 'Fenchel-Legendre 凸共轭、次微分、近端算子与稀疏恢复',
    relationBadge: '直接定理支撑',
  },
  acm_kkt: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-1',
    targetTitle: '凸集投影变分不等式、Lagrange 对偶、Slater 条件与 KKT 框架',
    relationBadge: '直接定理支撑',
  },
  acm_wkb: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch6-3',
    targetTitle: '奇异摄动、半经典 WKB、随机游走扩散极限与蒙特卡洛',
    relationBadge: '直接定理支撑',
  },
  acm_frechet: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-11',
    targetTitle: '2026 半决赛第 2 题：Sobolev 空间非线性泛函的 Fréchet 导数与牛顿二次收敛',
    relationBadge: '同型真题演练',
  },
  acm_lax_milgram: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch5-2',
    targetTitle: '弱导数、Lax-Milgram 定理、Céa 最优逼近引理与能量极小化等价性',
    relationBadge: '直接定理支撑',
  },
  acm_fem_energy: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-9',
    targetTitle: '2026 半决赛第 1 题：对流扩散方程 P1 有限元与一致 $L^2$ 能量稳定',
    relationBadge: '同型真题演练',
  },
  acm_symplectic: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch4-2',
    targetTitle: '线性多步法、BDF2 稳定域、Störmer 辛法与 Dahlquist 屏障',
    relationBadge: '计算方法工具',
  },
  acm_stiff_ode: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-8',
    targetTitle: '2025 半决赛第 6 题：经典刚性线性系统欧拉法与梯形法稳定性剖析',
    relationBadge: '计算方法工具',
  },
  acm_qr_eig: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-5',
    targetTitle: '2026 半决赛第 4 题：带位移 QR 迭代的相似不变性与特征值降阶分解',
    relationBadge: '同型真题演练',
  },
  acm_eig_card: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch3-2',
    targetTitle: 'Gershgorin 谱界、幂法、带位移 QR 迭代与正规矩阵不动点',
    relationBadge: '直接定理支撑',
  },
  acm_svd_prob: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-6',
    targetTitle: '2025 半决赛第 4 题：最佳标准正交子空间与 SVD / Eckart-Young 定理',
    relationBadge: '同型真题演练',
  },
  acm_svd_card: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch3-1',
    targetTitle: 'SVD 分解、Eckart-Young 最佳低秩逼近与亏秩最小二乘',
    relationBadge: '直接定理支撑',
  },
  acm_ortho_spline: {
    targetSite: ACM,
    targetKind: 'card' as const,
    targetId: 'kc-ch1-2',
    targetTitle: '正交多项式三项递推、第二类 Chebyshev 与三次样条弯曲极小性',
    relationBadge: '直接定理支撑',
  },
  acm_ortho_prob: {
    targetSite: ACM,
    targetKind: 'problem' as const,
    targetId: 'acm-p-2',
    targetTitle: '2023 半决赛第 2 题：带权正交多项式三项递推与 Golub-Welsch 矩阵',
    relationBadge: '同型真题演练',
  },

  // Probability & Statistics
  ps_mgf_cosh: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-3',
    targetTitle: '2020 半决赛第 1 题：有界零均值随机变量指数矩的精确双曲余弦上界',
    relationBadge: '同型真题演练',
  },
  ps_clt_mgf: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch2-3',
    targetTitle: 'Lindeberg–Feller 中心极限定理、凸性 MGF 上界与 Hoeffding 尾界',
    relationBadge: '直接定理支撑',
  },
  ps_doeblin: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-6',
    targetTitle: '2022 半决赛第 4 题：Doeblin 条件下的全变差严格收缩与指数遍历',
    relationBadge: '同型真题演练',
  },
  ps_markov: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch3-2',
    targetTitle: '马尔可夫链常返性、全变差耦合刻画与 Doeblin 谱隙指数混合',
    relationBadge: '直接定理支撑',
  },
  ps_brownian_exit: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-5',
    targetTitle: '2026 半决赛第 4 题：标准布朗运动区间 $(-a,a)$ 首出时 $\\tau_a$ 的二阶矩',
    relationBadge: '同型真题演练',
  },
  ps_brownian_card: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch3-3',
    targetTitle: '泊松过程、布朗运动反射原理、首出时高阶矩与 Itô 公式',
    relationBadge: '直接定理支撑',
  },
  ps_charfun: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch1-2',
    targetTitle: '特征函数、Lévy 连续性定理、稳定律与正态分布刻画',
    relationBadge: '直接定理支撑',
  },
  ps_stable: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-1',
    targetTitle: '2026 半决赛第 5 题：稳定分布特征函数求解与 $\\alpha \\le 1$ 有限一阶矩禁行定理',
    relationBadge: '同型真题演练',
  },
  ps_fwl_prob: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-9',
    targetTitle: '2026 半决赛第 2 题：分块线性回归 Frisch–Waugh–Lovell 残差投影定理',
    relationBadge: '误差统计工具',
  },
  ps_linmodel: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch5-3',
    targetTitle: '高斯线性模型、FWL 分块投影、留一公式与因果推断',
    relationBadge: '误差统计工具',
  },
  ps_fisher: {
    targetSite: PS,
    targetKind: 'card' as const,
    targetId: 'kc-ch4-3',
    targetTitle: '极大似然估计 MLE、Fisher 信息矩阵与 Cramér–Rao 方差下界',
    relationBadge: '误差统计工具',
  },
  ps_umvue: {
    targetSite: PS,
    targetKind: 'problem' as const,
    targetId: 'ps-p-7',
    targetTitle: '2022 半决赛第 5 题：高斯线性模型中信噪比 $\\gamma=x_1\\beta/\\sigma$ 的 UMVUE 构造',
    relationBadge: '误差统计工具',
  },

  // Cross-links between MathPhys and ZPY Mechanics
  mp_sliding_pend: {
    targetSite: MP,
    targetKind: 'problem' as const,
    targetId: 'yau-w-26-1',
    targetTitle: '2026 半决赛第 1 题：滑移单摆微振动、滑移圆锥摆与倒立摆张力',
    relationBadge: '分析力学高阶拓展',
  },
  mp_rotating_hoop: {
    targetSite: MP,
    targetKind: 'problem' as const,
    targetId: 'yau-w-25-1',
    targetTitle: '2025 半决赛第 1 题：旋转竖直圆环上的小珠、哈密顿量与超临界分岔',
    relationBadge: '分析力学高阶拓展',
  },
  mp_lagrange_card: {
    targetSite: MP,
    targetKind: 'card' as const,
    targetId: 'kc-ch1-1',
    targetTitle: '最小作用量、广义诺特定理与非定常约束雅可比积分',
    relationBadge: '直接定理支撑',
  },
  mp_euler_card: {
    targetSite: MP,
    targetKind: 'card' as const,
    targetId: 'kc-ch1-2',
    targetTitle: '开普勒 LRL 隐藏对称、滑移摆微振动与刚体欧拉方程',
    relationBadge: '直接定理支撑',
  },
  zpy_gear_stab: {
    targetSite: ZPY,
    targetKind: 'problem' as const,
    targetId: 'zpy-w-14-2',
    targetTitle: '第 14 届第 2 题：齿轮曲柄弹性系统运动微分方程、固有频率与平衡稳定性',
    relationBadge: '竞赛力学对照题',
  },
  zpy_wheelset: {
    targetSite: ZPY,
    targetKind: 'problem' as const,
    targetId: 'zpy-w-14-6',
    targetTitle: '第 14 届第 6 题：铁道锥形踏面轮对空间刚体运动与蛇行稳定性',
    relationBadge: '竞赛力学对照题',
  },
  zpy_elastica: {
    targetSite: ZPY,
    targetKind: 'problem' as const,
    targetId: 'zpy-w-15-nonlin',
    targetTitle: '周培源高阶真题专题：大挠度弹性压杆 Elastica 与非线性材料力学分析',
    relationBadge: '竞赛力学对照题',
  },
};

// ---------------------------------------------------------------------
// 1. Problem-level direct support links (keyed by problemId)
// ---------------------------------------------------------------------
const PROBLEM_LINKS: Record<string, CrossSiteLinkItem[]> = {
  // === yau-mathphys-studio (12 walkthrough problems) ===
  'yau-w-26-1': [
    { ...T.ana_ode_ham, whyHelpful: '提供多自由度保守系统平衡点稳定性判别、相轨迹封闭性与微振动线性化的严格 ODE 理论。' },
    { ...T.acm_eig_card, whyHelpful: '滑移摆与耦合微振动求简正频率归结为广义特征值 $\\det(K-\\omega^2 M)=0$，对称矩阵谱界与对角化直接适用。' },
    { ...T.zpy_gear_stab, whyHelpful: '同属约束机构拉格朗日方程展开、循环坐标消元与固有频率求解的经典竞赛模型，可互相印证步骤。' },
  ],
  'yau-w-25-1': [
    { ...T.ana_ode_ham, whyHelpful: '旋转圆环小珠的超临界叉形分岔与平衡点失稳，直接对应 Lyapunov 稳定性判据与平面哈密顿相图理论。' },
    { ...T.ana_duffing, whyHelpful: '无阻尼 Duffing 方程的能量首次积分与闭轨周期分析，与圆环小珠四次有效势在分岔点附近的相图结构完全同型。' },
  ],
  'yau-w-25-bi': [
    { ...T.acm_frechet, whyHelpful: 'Born-Infeld 作用量含非线性平方根密度，其变分极值与场方程推导直接对应 Sobolev 空间非线性泛函的 Fréchet 导数。' },
    { ...T.ana_pde_max, whyHelpful: '背景电磁场中小扰动光速色散关系归结为拟线性双曲 PDE 的特征锥与特征线分析。' },
  ],
  'yau-w-26-2': [
    { ...T.ana_harmonic, whyHelpful: '轴对称无源区磁标势满足拉普拉斯方程，由调和函数均值性质与唯一性可直接从轴上磁场递推近轴展开。' },
    { ...T.acm_ortho_spline, whyHelpful: '近轴磁场按勒让德多项式 $P_l(\\cos\\theta)$ 展开并消去高阶不均匀项，直接依赖正交多项式递推与零点性质。' },
  ],
  'yau-w-23-4': [
    { ...T.ana_heat_kernel, whyHelpful: '一维无质量玻色气体在圆周上的配分函数与热核迹展开同构，短时高斯估计与 Poisson 求和可直接导出低温 CFT 标度律。' },
    { ...T.ana_residue, whyHelpful: '玻色爱因斯坦积分与 Riemann $\\zeta(2)=\\pi^2/6$ 求值可直接用围道留数法或 Mellin 变换完成。' },
  ],
  'yau-w-25-bh': [
    { ...T.acm_lse_legendre, whyHelpful: '正则自由能 $-\\beta^{-1}\\ln Z(\\beta)$ 是 Log-Sum-Exp 凸函数，黑洞负热容恰源于微正则熵非凹导致 Fenchel-Legendre 对偶失效。' },
    { ...T.acm_fenchel, whyHelpful: '微正则熵 $S(E)$ 与正则自由能 $F(\\beta)$ 的双共轭包络关系，是判定系综不等价与有限热浴稳定性的严格数学工具。' },
  ],
  'yau-w-22-1': [
    { ...T.ana_hilbert, whyHelpful: 'Wigner 对称定理与反幺正算符共轭内积性质，建立在 Hilbert 空间 Riesz 表示定理与正交基分解之上。' },
    { ...T.ana_sl, whyHelpful: '一维束缚态非简并进而可取实波函数的结论，可由自伴 Sturm–Liouville 边值问题特征值单重性直接严格证明。' },
  ],
  'yau-w-23-2': [
    { ...T.ana_heisenberg, whyHelpful: '谐振子高斯基态使 Heisenberg 不确定性不等式取等，该题给出 Schwartz 空间中极值函数的严格分析证明。' },
    { ...T.ana_bch, whyHelpful: '二维谐振子手性升降算符与磁平移算符对易代数，直接依赖矩阵指数 Baker–Campbell–Hausdorff 恒等式。' },
  ],
  'yau-w-22-3': [
    { ...T.acm_frechet, whyHelpful: '测地线方程与 Killing 矢量变分恒等式，本质是黎曼能量泛函的一阶与二阶 Fréchet 变分计算。' },
    { ...T.ana_ode_ham, whyHelpful: '测地线作为哈密顿流，Killing 矢量对应的守恒量直接给出相空间首次积分并降阶求解。' },
  ],
  'yau-w-24-hr': [
    { ...T.acm_wkb, whyHelpful: '霍金辐射穿隧率与黑洞准正则模的半经典计算，直接用到 WKB 连接公式与渐近匹配方法。' },
    { ...T.ana_massera, whyHelpful: '蒸发质量微分方程 $\\mathrm{d}M/\\mathrm{d}t \\propto -M^{-2}$ 的有限时间奇点与解的延拓分析属于标量非线性 ODE 理论。' },
  ],
  'yau-w-25-on': [
    { ...T.acm_lse_legendre, whyHelpful: '量子有效作用量 $\\Gamma[\\phi]$ 是连通生成泛函 $W[J]$ 的 Legendre 变换，其凸包构造解释自发破缺与麦克斯韦构造。' },
    { ...T.acm_kkt, whyHelpful: '在 $O(N)$ 约束流形 $|\\vec{\\phi}|^2=v^2$ 上求真空极小与 Goldstone 切空间，直接对应带等式约束的拉格朗日乘子与 KKT 条件。' },
  ],
  'yau-w-25-mx': [
    { ...T.ana_distrib, whyHelpful: '库仑规范横向 $\\delta_{ij}^\\perp(\\mathbf{x})$ 的广义函数定义、动量空间投影与退化维度行为，需要 Sobolev 与分布理论支撑。' },
    { ...T.ana_pde_wave, whyHelpful: '无质量规范场自由传播的因果光锥与 $d=2$ 维无横向自由度退化，可直接对照 $d$ 维波动方程基本解结构。' },
  ],

  // === zpy-mechanics-studio (12 walkthrough problems) ===
  'zpy-w-15-1': [
    { ...T.ana_ode_ham, whyHelpful: 'Reuleaux 三角与半圆柱纯滚动的瞬时加速度与平衡稳定性，可结合完整几何约束与广义坐标相空间方法验证。' },
    { ...T.mp_sliding_pend, whyHelpful: '同样含移动接触与无内力约束消元，对照拉格朗日方程加循环坐标法可快速校核动力学方程结果。' },
  ],
  'zpy-w-14-1': [
    { ...T.acm_svd_card, whyHelpful: '多跨静定组合梁平衡方程组实质为稀疏线性方程组，矩阵秩与条件数判别决定机构是否静定或瞬变。' },
    { ...T.acm_lax_milgram, whyHelpful: '结构平衡方程与虚功原理弱形式等价，可用来统一检验支座反力与内力协调性。' },
  ],
  'zpy-w-14-2': [
    { ...T.ana_ode_ham, whyHelpful: '齿轮曲柄弹性系统的平衡位置稳定性与微振动相轨分析，直接对应 Lyapunov 稳定性与势能二阶变分判据。' },
    { ...T.mp_rotating_hoop, whyHelpful: '同属单自由度机构势能求极值、固有频率展开与失稳分岔判别的典型竞赛大题。' },
    { ...T.acm_eig_card, whyHelpful: '多自由度弹性系统求各阶固有频率可统一写成对称矩阵广义特征值问题并用 Gershgorin 谱界估范围。' },
  ],
  'zpy-w-14-6': [
    { ...T.ana_ode_ham, whyHelpful: '铁道轮对蛇行运动临界速度是经典的线性失稳与 Hopf 分岔问题，可直接用特征值实部过零判据分析。' },
    { ...T.mp_euler_card, whyHelpful: '空间刚体定点转动角速度合成、欧拉角运动学与陀螺力矩方程，在数学物理刚体模块中有系统推导。' },
  ],
  'zpy-w-13-1': [
    { ...T.ana_massera, whyHelpful: '多体非光滑分段碰撞过程的分段 ODE 延拓与能量单调耗散估计，可借助标量微分不等式严格控制。' },
    { ...T.acm_symplectic, whyHelpful: '多体分段碰撞的数值验证需区分守恒段辛积分与碰撞瞬时冲量跳变，避免能量漂移。' },
  ],
  'zpy-w-14-mm': [
    { ...T.acm_eig_card, whyHelpful: '圆轴弯扭组合主应力与莫尔圆极值，数学上是实对称二阶应力张量的特征值与谱分解问题。' },
    { ...T.acm_lax_milgram, whyHelpful: '超静定杆系变形协调条件与最小余能原理，严格对应椭圆型变分问题的 Lax-Milgram 唯一解定理。' },
  ],
  'zpy-w-15-nonlin': [
    { ...T.ana_duffing, whyHelpful: '大挠度弹性压杆 Elastica 满足非线性单摆微分方程 $\\theta\'\'+\\lambda\\sin\\theta=0$，其首次积分与周期解证明与 Duffing 振子完全同法。' },
    { ...T.acm_frechet, whyHelpful: '非线性本构与大变形弹性体的平衡方程求解，直接对应能量泛函 Fréchet 导数为零与牛顿迭代线性化。' },
  ],
  'zpy-w-08-1': [
    { ...T.mp_sliding_pend, whyHelpful: '光滑半圆盘上小球下滑与脱离临界角问题，与滑移单摆大角度约束反力求解同属质心守恒加能量守恒模型。' },
    { ...T.ana_ode_ham, whyHelpful: '脱离条件对应约束力过零时刻，可用哈密顿首次积分把二阶约束方程化为一阶代数不等式。' },
  ],
  'zpy-w-07-1': [
    { ...T.mp_sliding_pend, whyHelpful: '半球形高脚杯内小球下滑引起临界侧倾，与滑移摆求瞬间支座力矩及约束反力具有相同分析力学结构。' },
    { ...T.acm_kkt, whyHelpful: '不发生滑动且不发生侧倾的临界不等式约束，数学上是带互补松弛条件的不等式极值判定。' },
  ],
  'zpy-w-11-mm': [
    { ...T.ana_sl, whyHelpful: '带弹性支承压杆的欧拉屈曲方程 $EI w\'\'+Pw=0$ 配 Robin 弹性边界条件，严格属于自伴 Sturm–Liouville 特征值问题。' },
    { ...T.acm_qr_eig, whyHelpful: '多跨或变截面压杆离散后的屈曲临界荷载求解，归结为矩阵最小特征值计算。' },
  ],
  'zpy-w-12-en': [
    { ...T.acm_lax_milgram, whyHelpful: '莫尔图乘法、卡氏定理与超静定力法正则方程，数学本质是内积空间能量泛函的 Ritz 正交投影。' },
    { ...T.acm_ortho_spline, whyHelpful: '梁弯曲应变能 $\\frac{1}{2}\\int EI(w\'\')^2\\,\\mathrm{d}x$ 极小化与三次样条二阶导能量极小性完全一致。' },
  ],
  'zpy-w-15-exp': [
    { ...T.ps_fwl_prob, whyHelpful: '弯扭组合圆管电测布片分离正应变与切应变通道，数学上等价于线性模型的正交分块投影与 FWL 残差分解。' },
    { ...T.ps_fisher, whyHelpful: '多组应变片桥路数据回归与不确定度评定，直接由高斯误差最小二乘与 Fisher 信息方差下界给出最优布片精度。' },
  ],

  // === Reciprocal links on Analysis / Applied / ProbStat key problems ===
  'ana-p-4': [
    { targetSite: MP, targetKind: 'card', targetId: 'kc-ch4-3', targetTitle: '微扰变分、Hellmann-Feynman、玻恩散射与光学定理', relationBadge: '数学物理应用', whyHelpful: '物理散射理论中的 Lippmann-Schwinger 方程与玻恩级数收敛，正是该薛定谔预解紧扰动算子可逆性的直接应用。' },
  ],
  'ana-p-6': [
    { targetSite: MP, targetKind: 'problem', targetId: 'yau-w-23-2', targetTitle: '2023 半决赛第 2 题：二维谐振子手性升降算符与 Fock-Darwin 能谱', relationBadge: '数学物理应用', whyHelpful: '谐振子相干态与基态波函数正是使 Heisenberg 不确定性不等式取等的高斯极值函数。' },
  ],
  'ana-p-9': [
    { targetSite: MP, targetKind: 'problem', targetId: 'yau-w-25-1', targetTitle: '2025 半决赛第 1 题：旋转竖直圆环上的小珠与超临界分岔', relationBadge: '数学物理应用', whyHelpful: '圆环小珠在临界角速度处的有效势展开正是四次 Duffing 型势能。' },
    { ...T.zpy_elastica, whyHelpful: '大挠度压杆 Elastica 的非线性弯曲微分方程同样采用首次积分与椭圆型周期轨方法。' },
  ],
  'ana-p-11': [
    { targetSite: MP, targetKind: 'problem', targetId: 'yau-w-23-4', targetTitle: '2023 半决赛第 4 题：一维无质量玻色气体自由能与 CFT 标度', relationBadge: '数学物理应用', whyHelpful: '圆周热核基本解的谱展开与一维热场论配分函数完全同构。' },
  ],
  'acm-p-12': [
    { targetSite: MP, targetKind: 'problem', targetId: 'yau-w-25-bh', targetTitle: '2025 总决赛团体第 2 题：指数态密度、黑洞负热容与有限热浴稳定性', relationBadge: '数学物理应用', whyHelpful: '热力学自由能与熵的 Legendre 对偶及其在负热容区的失效，是 Log-Sum-Exp 凸共轭的经典物理实例。' },
  ],
  'ps-p-3': [
    { targetSite: MP, targetKind: 'card', targetId: 'kc-ch3-3', targetTitle: '1D/2D 伊辛精确解、朗道平均场与 1D 长程伊辛临界性', relationBadge: '数学物理应用', whyHelpful: '有界对称变量指数矩上界 $\\cosh(\\lambda)$ 恰好对应单自旋伊辛模型的精确配分函数。' },
  ],
  'ps-p-6': [
    { targetSite: MP, targetKind: 'card', targetId: 'kc-ch3-3', targetTitle: '1D/2D 伊辛精确解、朗道平均场与 1D 长程伊辛临界性', relationBadge: '数学物理应用', whyHelpful: 'Doeblin 谱隙与全变差指数收缩直接刻画伊辛模型 Metropolis 采样在高温区的指数级混合速度。' },
  ],
  'ps-p-9': [
    { targetSite: ZPY, targetKind: 'problem', targetId: 'zpy-w-15-exp', targetTitle: '基础力学实验核心题：弯扭组合圆管电测布片方案与主应力分离测定', relationBadge: '力学实验应用', whyHelpful: '电测桥路利用对称布片正交抵消弯曲与扭转信号，正是线性模型分块投影的物理实现。' },
  ],
};

// ---------------------------------------------------------------------
// 2. Card-level direct support links (keyed by `${appId}:${cardId}`)
// ---------------------------------------------------------------------
const CARD_LINKS: Record<string, CrossSiteLinkItem[]> = {
  // === yau-mathphys-studio (all 18 cards) ===
  'yau-mathphys-studio:kc-ch1-1': [
    { ...T.acm_frechet, whyHelpful: '最小作用量原理与欧拉-拉格朗日方程的严格泛函微积分基础，由 Sobolev 空间 Fréchet 导数直接给出。' },
    { ...T.acm_kkt, whyHelpful: '带完整或非完整约束的拉格朗日乘子法对应约束优化的一阶必要条件。' },
  ],
  'yau-mathphys-studio:kc-ch1-2': [
    { ...T.ana_ode_ham, whyHelpful: '滑移摆微振动、刚体中间轴失稳与旋转环分岔均依赖 Lyapunov 函数与平面哈密顿相轨分析。' },
    { ...T.ana_duffing, whyHelpful: '非线性恢复力保守系统的闭轨存在性与周期估计实战真题。' },
    { ...T.zpy_wheelset, whyHelpful: '周培源 30 分压轴题用刚体空间欧拉角与稳定性分析求解轮对蛇行运动，与刚体动力学高度互补。' },
  ],
  'yau-mathphys-studio:kc-ch1-3': [
    { ...T.ana_bch, whyHelpful: '正则变换的生成函数流与李级数指数映射直接用到 BCH 矩阵指数恒等式。' },
    { ...T.acm_symplectic, whyHelpful: 'Störmer 辛算法在离散时间步精确保持相空间辛面积，与刘维尔定理直接对应。' },
  ],
  'yau-mathphys-studio:kc-ch2-1': [
    { ...T.ana_harmonic, whyHelpful: '静电场拉普拉斯边值与球面镜像唯一性依赖调和函数极值原理与保形映射性质。' },
    { ...T.ana_liouville, whyHelpful: '无穷远衰减条件下的调和与次调和函数唯一性真题演练。' },
    { ...T.acm_ortho_spline, whyHelpful: '轴对称多极展开与同轴线圈近轴磁场展开直接利用正交多项式三项递推关系。' },
  ],
  'yau-mathphys-studio:kc-ch2-2': [
    { ...T.ana_pde_wave, whyHelpful: '麦克斯韦波包传播、推迟势光锥与有限传播速度严格对应波动方程 d\'Alembert 与 Kirchhoff 公式。' },
    { ...T.ana_schwartz, whyHelpful: '波包衍射、群速度色散与角谱分解直接运用 Plancherel 定理与 Fourier 变换性质。' },
  ],
  'yau-mathphys-studio:kc-ch2-3': [
    { ...T.acm_frechet, whyHelpful: 'Born-Infeld 与 $d$ 维麦克斯韦作用量变分直接用到非线性泛函的 Fréchet 导数计算。' },
    { ...T.ana_distrib, whyHelpful: '点电荷奇异性与 $d$ 维格林函数需要广义函数和弱导数严格处理。' },
  ],
  'yau-mathphys-studio:kc-ch3-1': [
    { ...T.acm_lse_legendre, whyHelpful: '四大热力学势相互转换与正则涨落正定性，严格对应 Log-Sum-Exp 凸性与 Fenchel-Legendre 对偶。' },
    { ...T.ps_clt_mgf, whyHelpful: '配分函数对数 $\\ln Z(\\beta)$ 即累积量生成函数，二阶导给出能量方差与热容涨落关系。' },
  ],
  'yau-mathphys-studio:kc-ch3-2': [
    { ...T.ana_heat_kernel, whyHelpful: '热配分函数谱求和与高温/低温渐近展开可借助圆周热核基本解与 Poisson 求和推导。' },
    { ...T.ana_residue, whyHelpful: '量子气体多对数积分与 Sommerfeld 低温展开可用围道留数技巧高效计算。' },
  ],
  'yau-mathphys-studio:kc-ch3-3': [
    { ...T.ps_mgf_cosh, whyHelpful: '有界对称随机变量指数矩的双曲余弦精确上界与单自旋伊辛配分函数完全同形。' },
    { ...T.ps_doeblin, whyHelpful: 'Doeblin 谱隙收缩定理直接给出伊辛模型马尔可夫链遍历性与关联长度衰减的严格证明。' },
    { ...T.acm_wkb, whyHelpful: '鞍点法求平均场自由能以及蒙特卡洛抽样误差分析在该卡有集中整理。' },
  ],
  'yau-mathphys-studio:kc-ch4-1': [
    { ...T.ana_hilbert, whyHelpful: 'Wigner 定理、反幺正时间反演与态空间内积结构以 Hilbert 空间 Riesz 表示为基础。' },
    { ...T.ana_sl, whyHelpful: '一维束缚态波函数非简并及实值性可通过 Sturm–Liouville 自伴算子理论一步验证。' },
  ],
  'yau-mathphys-studio:kc-ch4-2': [
    { ...T.ana_heisenberg, whyHelpful: '谐振子相干态与最小不确定性波包直接对应 Schwartz 空间 Heisenberg 不确定性极值真题。' },
    { ...T.ana_bch, whyHelpful: '升降算符、$SU(2)$ 旋转与朗道能级磁平移算符计算依赖 BCH 公式。' },
  ],
  'yau-mathphys-studio:kc-ch4-3': [
    { ...T.ana_schrodinger_res, whyHelpful: '玻恩散射预解式与紧扰动可逆性真题，是散射理论 Lippmann-Schwinger 方程的严格泛函版本。' },
    { ...T.ana_hardy, whyHelpful: '三维 Hardy 不等式与最优常数直接用于证明库仑势与 $1/r^2$ 势哈密顿量下有界。' },
    { ...T.acm_wkb, whyHelpful: '半经典 WKB 连接公式与相移渐近估计在该卡系统汇总。' },
  ],
  'yau-mathphys-studio:kc-ch5-1': [
    { ...T.acm_frechet, whyHelpful: '利用测地线拉格朗日量速求克氏符与 Killing 变分方程，本质为曲线能量泛函的一阶变分。' },
    { ...T.ana_ode_ham, whyHelpful: 'Killing 矢量给出的测地线守恒量直接用于相空间降阶。' },
  ],
  'yau-mathphys-studio:kc-ch5-2': [
    { ...T.ana_ode_ham, whyHelpful: '史瓦西有效势圆形轨道稳定性、ISCO 临界点与相轨分析直接对应平面哈密顿稳定性判据。' },
    { ...T.ana_duffing, whyHelpful: '史瓦西轨道方程 $u\'\'+u=M/L^2+3Mu^2$ 与非线性振子首次积分求周期及进动完全同法。' },
  ],
  'yau-mathphys-studio:kc-ch5-3': [
    { ...T.acm_wkb, whyHelpful: '黑洞视界附近霍金穿隧谱与引力波准正则模均直接用到半经典 WKB 近似。' },
    { ...T.ana_pde_wave, whyHelpful: '弱场引力波四极辐射与光锥因果结构直接对应四维波动方程推迟格林函数。' },
  ],
  'yau-mathphys-studio:kc-ch6-1': [
    { ...T.ana_distrib, whyHelpful: '等时对易子与横向 $\\delta^\\perp$ 均属于缓增广义函数，需用分布检验函数与弱导数严格运算。' },
    { ...T.ana_pde_wave, whyHelpful: '标量场微因果性即类空间隔对易子为零，与双曲波动方程有限传播速度直接等价。' },
  ],
  'yau-mathphys-studio:kc-ch6-2': [
    { ...T.ana_residue, whyHelpful: 'Feynman 传播子 $i\\epsilon$ 围道绕行、Wick 转动与闭合回路积分留数计算均依赖复分析留数定理。' },
    { ...T.ps_charfun, whyHelpful: '自由场 Wick 定理的多点收缩结构，与高斯随机变量特征函数高阶矩展开在代数上完全一致。' },
  ],
  'yau-mathphys-studio:kc-ch6-3': [
    { ...T.acm_lse_legendre, whyHelpful: '有效作用量 $\\Gamma[\\phi]$ 与连通泛函 $W[J]$ 互为 Fenchel-Legendre 凸共轭。' },
    { ...T.acm_kkt, whyHelpful: '非线性 $\\sigma$ 模型在球面约束流形上的变分与 Goldstone 模态分解对应约束极值条件。' },
  ],

  // === zpy-mechanics-studio (all 18 cards) ===
  'zpy-mechanics-studio:kc-ch1-1': [
    { ...T.acm_svd_card, whyHelpful: '空间力系平衡方程的线性相关性与静不定次数，由系数矩阵的秩与 SVD 零空间维数直接判定。' },
  ],
  'zpy-mechanics-studio:kc-ch1-2': [
    { ...T.acm_svd_card, whyHelpful: '多跨组合梁与复杂桁架节点平衡方程组对应大型稀疏线性系统，矩阵满秩是静定无多余约束的充要条件。' },
  ],
  'zpy-mechanics-studio:kc-ch1-3': [
    { ...T.acm_kkt, whyHelpful: '库仑摩擦自锁与临界侧倾不等式约束 $|F_s| \\le \\mu N$，数学上对应带不等式约束的变分不等式与 KKT 互补条件。' },
  ],
  'zpy-mechanics-studio:kc-ch2-1': [
    { ...T.mp_lagrange_card, whyHelpful: '非惯性系科氏加速度与离心惯性力在分析力学拉格朗日量中自动生成，可与矢量合成法交叉验证符号。' },
  ],
  'zpy-mechanics-studio:kc-ch2-2': [
    { ...T.mp_sliding_pend, whyHelpful: '瞬心法与质心系等效法在滑移摆、纯滚动竞赛压轴题中可直接心算检验等效转动惯量。' },
  ],
  'zpy-mechanics-studio:kc-ch2-3': [
    { ...T.mp_euler_card, whyHelpful: '刚体定点转动欧拉角分解、角速度合成与刚体欧拉动力学方程在数学物理卡中给出完整张量形式。' },
    { ...T.ana_bch, whyHelpful: '三维有限转动矩阵指数 $e^{\\theta \\hat{\\omega}}$ 不可交换性由矩阵指数 BCH 公式严格刻画。' },
  ],
  'zpy-mechanics-studio:kc-ch3-1': [
    { ...T.mp_sliding_pend, whyHelpful: '动量矩定理相对瞬心与相对质心的附加项区别，可在滑移摆大角度约束反力真题中强化训练。' },
  ],
  'zpy-mechanics-studio:kc-ch3-2': [
    { ...T.acm_symplectic, whyHelpful: '刚体碰撞前后的冲量矩跳变与连续运动段能量守恒，可在动力学数值积分稳定性对照中加深理解。' },
  ],
  'zpy-mechanics-studio:kc-ch3-3': [
    { ...T.mp_rotating_hoop, whyHelpful: '旋转圆环小珠的势能稳定判别、超临界分岔与微振动频率，是拉格朗日方程与稳定性分析的经典高阶题。' },
    { ...T.ana_ode_ham, whyHelpful: '势能二阶变分正定推出平衡稳定的严格数学依据是 Lyapunov 直接法定理。' },
    { ...T.acm_eig_card, whyHelpful: '多自由度耦合微振动久期方程 $\\det(K-\\omega^2 M)=0$ 归结为广义对称特征值问题。' },
  ],
  'zpy-mechanics-studio:kc-ch4-1': [
    { ...T.acm_lax_milgram, whyHelpful: '杆系小变形平衡方程与几何协调条件等价于最小势能原理的椭圆变分弱解问题。' },
  ],
  'zpy-mechanics-studio:kc-ch4-2': [
    { ...T.ana_harmonic, whyHelpful: '非圆截面弹性扭转的 Prandtl 应力函数满足二维泊松方程，薄壁闭口截面的环流性质由调和函数理论保证。' },
  ],
  'zpy-mechanics-studio:kc-ch4-3': [
    { ...T.acm_ortho_spline, whyHelpful: '欧拉-伯努利梁弯曲应变能 $\\int (w\'\')^2\\,\\mathrm{d}x$ 极小化与三次样条弯曲极小性在数学上完全相同。' },
    { ...T.ana_fourier_diag, whyHelpful: '集中力偶与均布荷载引起的剪力弯矩跳变，对应周期展开傅里叶系数衰减与跳点阶梯性质。' },
  ],
  'zpy-mechanics-studio:kc-ch5-1': [
    { ...T.acm_qr_eig, whyHelpful: '三维应力状态主应力求解与莫尔圆半径，数学上即 $3\\times 3$ 实对称应力张量的正交相似对角化与特征值计算。' },
    { ...T.acm_eig_card, whyHelpful: 'Gershgorin 圆盘定理可直接给出应力张量特征值的快速区间界估计。' },
  ],
  'zpy-mechanics-studio:kc-ch5-2': [
    { ...T.acm_kkt, whyHelpful: 'Tresca 六边形屈服面与 von Mises 椭球屈服面均构成应力空间凸集，强度安全域与凸优化投影直接相连。' },
  ],
  'zpy-mechanics-studio:kc-ch5-3': [
    { ...T.ana_sl, whyHelpful: '压杆欧拉失稳临界荷载与多平面支承特征方程，严格属于自伴 Sturm–Liouville 边值特征值与振荡比较问题。' },
    { ...T.ana_duffing, whyHelpful: '几何非线性大挠度 Elastica 屈曲后路径求解需要非线性保守 ODE 首次积分分析。' },
  ],
  'zpy-mechanics-studio:kc-ch6-1': [
    { ...T.acm_lax_milgram, whyHelpful: '应变能、卡氏定理与力法正则方程对应能量内积空间中的 Ritz 正交投影与 Lax-Milgram 唯一解。' },
    { ...T.acm_fem_energy, whyHelpful: '有限元弱形式与能量稳定性分析直接推广了材料力学中的单元刚度矩阵与图乘思想。' },
  ],
  'zpy-mechanics-studio:kc-ch6-2': [
    { ...T.ana_ode_ham, whyHelpful: '自由落体冲击动荷系数 $K_d$ 由能量守恒导出，考虑弹性阻尼与高阶模态时归结为二阶振动 ODE 分析。' },
  ],
  'zpy-mechanics-studio:kc-ch6-3': [
    { ...T.ps_fwl_prob, whyHelpful: '惠斯通电桥多片组桥隔离弯矩、轴力与温度漂移，数学上对应高斯线性模型的分块正交投影。' },
    { ...T.ps_fisher, whyHelpful: '实验应变回归拟合、置信区间与最小方差估计直接依赖 MLE 与 Fisher 信息下界。' },
  ],
};

// ---------------------------------------------------------------------
// 3. Chapter-level fallback direct support for MockBank questions
// ---------------------------------------------------------------------
const CHAPTER_LINKS: Record<string, CrossSiteLinkItem[]> = {
  'yau-mathphys-studio:ch1': [
    { ...T.ana_ode_ham, whyHelpful: '经典力学平衡稳定性、相轨封闭与分岔判别由平面哈密顿与 Lyapunov 理论提供严格证明框架。' },
    { ...T.ana_duffing, whyHelpful: '无阻尼非线性振子首次积分与周期解证明真题，直接支撑微振动与大角度力学大题。' },
    { ...T.acm_symplectic, whyHelpful: 'Störmer 辛算法保持相空间体积，直观印证刘维尔定理与哈密顿流结构。' },
  ],
  'yau-mathphys-studio:ch2': [
    { ...T.ana_harmonic, whyHelpful: '静电边值与镜像法唯一性由调和函数极值原理与保形映射直接保证。' },
    { ...T.ana_pde_wave, whyHelpful: '电磁波传播与推迟势因果光锥直接对应双曲波动方程有限传播速度理论。' },
    { ...T.acm_ortho_spline, whyHelpful: '轴对称多极展开与场均匀性展开依赖勒让德正交多项式三项递推关系。' },
  ],
  'yau-mathphys-studio:ch3': [
    { ...T.acm_lse_legendre, whyHelpful: '配分函数自由能与熵的 Legendre 变换正是 Log-Sum-Exp 凸性与 Fenchel-Legendre 负熵共轭。' },
    { ...T.ps_mgf_cosh, whyHelpful: '有界对称变量指数矩精确上界与单自旋伊辛配分函数同构，助力统计力学不等式放缩。' },
    { ...T.ps_doeblin, whyHelpful: 'Doeblin 谱隙条件给出马尔可夫链与伊辛采样的指数遍历速率估计。' },
  ],
  'yau-mathphys-studio:ch4': [
    { ...T.ana_schrodinger_res, whyHelpful: '薛定谔预解紧扰动算子可逆性真题，直接夯实量子散射与自伴谱微扰理论。' },
    { ...T.ana_heisenberg, whyHelpful: 'Schwartz 空间 Heisenberg 不确定性不等式与高斯极值证明真题。' },
    { ...T.acm_wkb, whyHelpful: '半经典 WKB 连接公式与渐近展开为量子势垒穿隧与能级量子化提供统一计算工具。' },
  ],
  'yau-mathphys-studio:ch5': [
    { ...T.acm_frechet, whyHelpful: '测地线与爱因斯坦-希尔伯特作用量变分直接用到泛函 Fréchet 导数技术。' },
    { ...T.ana_ode_ham, whyHelpful: '史瓦西有效势轨道稳定性与 Killing 矢量守恒量降阶对应哈密顿相轨理论。' },
  ],
  'yau-mathphys-studio:ch6': [
    { ...T.ana_distrib, whyHelpful: '场论对易子、格林函数与库仑规范横向 $\\delta^\\perp$ 均以广义函数和 Sobolev 理论为基础。' },
    { ...T.ana_residue, whyHelpful: '传播子 $i\\epsilon$ 围道与 Wick 转动积分直接依赖复分析留数计算。' },
    { ...T.acm_lse_legendre, whyHelpful: '有效作用量 $\\Gamma[\\phi]$ 与连通泛函 $W[J]$ 的 Legendre 对偶对应凸共轭理论。' },
  ],
  'zpy-mechanics-studio:ch1': [
    { ...T.acm_kkt, whyHelpful: '摩擦锥自锁与刚体临界侧倾不等式条件可纳入带不等式约束的变分与 KKT 框架理解。' },
    { ...T.acm_svd_card, whyHelpful: '多体静定组合梁平衡方程组的秩与零空间对应机构静定性判别。' },
  ],
  'zpy-mechanics-studio:ch2': [
    { ...T.mp_euler_card, whyHelpful: '刚体定点转动欧拉角分解与轮对空间运动学在数学物理刚体模块中有系统张量推导。' },
    { ...T.mp_sliding_pend, whyHelpful: '纯滚动与移动约束合成运动可与丘赛滑移单摆真题对照训练。' },
  ],
  'zpy-mechanics-studio:ch3': [
    { ...T.mp_rotating_hoop, whyHelpful: '旋转圆环小珠平衡稳定性与超临界分岔是分析力学与微振动高频母题。' },
    { ...T.ana_ode_ham, whyHelpful: '微振动平衡稳定性与相轨封闭的严格判据由 Lyapunov 直接法给出。' },
    { ...T.acm_eig_card, whyHelpful: '耦合振动固有频率归结为对称矩阵广义特征值求解与谱界估计。' },
  ],
  'zpy-mechanics-studio:ch4': [
    { ...T.acm_ortho_spline, whyHelpful: '梁挠度微分方程与最小弯曲应变能直接对应三次样条二阶导能量极小性。' },
    { ...T.ana_harmonic, whyHelpful: '非圆截面弹性扭转应力函数满足二维泊松方程，与调和函数边值紧密相连。' },
  ],
  'zpy-mechanics-studio:ch5': [
    { ...T.ana_sl, whyHelpful: '欧拉压杆屈曲临界荷载与弹性支承特征方程严格对应自伴 Sturm–Liouville 特征值问题。' },
    { ...T.acm_qr_eig, whyHelpful: '三维应力张量主应力与莫尔圆半径本质为实对称矩阵特征值分解。' },
    { ...T.ana_duffing, whyHelpful: '大挠度压杆 Elastica 屈曲后非线性微分方程与 Duffing 振子首次积分同法。' },
  ],
  'zpy-mechanics-studio:ch6': [
    { ...T.acm_lax_milgram, whyHelpful: '卡氏定理、莫尔图乘法与力法正则方程对应能量内积空间的 Lax-Milgram 变分投影。' },
    { ...T.ps_fwl_prob, whyHelpful: '基础力学实验应变电测桥路通道隔离与误差回归对应高斯线性模型 FWL 正交投影。' },
  ],
};

// ---------------------------------------------------------------------
// 4. Home Dashboard curated overview map (shown on MathPhys & ZPY)
// ---------------------------------------------------------------------
export interface CrossSiteOverviewGroup {
  trackTitle: string;
  targetSite: StudioAppId;
  summary: string;
  items: CrossSiteLinkItem[];
}

export function getHomeCrossSiteOverview(): CrossSiteOverviewGroup[] {
  const appId = SITE_CONFIG.appId as StudioAppId;
  if (appId === MP) {
    return [
      {
        trackTitle: '分析与微分方程支撑',
        targetSite: ANA,
        summary: '覆盖薛定谔预解算子、Heisenberg 不确定性极值、Duffing 相轨、热核基本解与广义函数。',
        items: [
          { ...T.ana_schrodinger_res, whyHelpful: '直接夯实量子散射预解式与紧扰动谱分析。' },
          { ...T.ana_heisenberg, whyHelpful: '严格证明量子力学不确定性不等式与高斯基态极值。' },
          { ...T.ana_heat_kernel, whyHelpful: '支撑热场论圆周配分函数、热核展开与 CFT 标度。' },
        ],
      },
      {
        trackTitle: '应用与计算数学支撑',
        targetSite: ACM,
        summary: '覆盖 Log-Sum-Exp 与热力学 Legendre 共轭、Sobolev Fréchet 变分、WKB 与辛积分。',
        items: [
          { ...T.acm_lse_legendre, whyHelpful: '直接对应自由能与熵的 Legendre 对偶及黑洞负热容分析。' },
          { ...T.acm_frechet, whyHelpful: '支撑非线性电动力学与广义相对论泛函变分计算。' },
          { ...T.acm_wkb, whyHelpful: '统一掌握半经典 WKB 连接公式、量子穿隧与蒙特卡洛方法。' },
        ],
      },
      {
        trackTitle: '概率与统计支撑',
        targetSite: PS,
        summary: '覆盖伊辛单自旋指数矩上界、马尔可夫链 Doeblin 谱隙遍历、布朗运动首出时与特征函数。',
        items: [
          { ...T.ps_mgf_cosh, whyHelpful: '精确双曲余弦指数矩上界对应单自旋伊辛模型配分函数。' },
          { ...T.ps_doeblin, whyHelpful: '给出伊辛采样与转移矩阵指数级混合的严格证明。' },
          { ...T.ps_brownian_exit, whyHelpful: '支撑朗之万随机动力学与布朗扩散首出时间矩计算。' },
        ],
      },
    ];
  }
  if (appId === ZPY) {
    return [
      {
        trackTitle: '分析与微分方程支撑',
        targetSite: ANA,
        summary: '覆盖压杆屈曲 Sturm–Liouville 特征值、大挠度 Elastica 非线性周期解与轮对蛇行稳定性。',
        items: [
          { ...T.ana_sl, whyHelpful: '严格统一弹性支承压杆欧拉屈曲特征方程与振荡判据。' },
          { ...T.ana_duffing, whyHelpful: '直接支撑大挠度弹性压杆 Elastica 非线性微分方程首次积分。' },
          { ...T.ana_ode_ham, whyHelpful: '直接用于机构微振动平衡稳定与轮对蛇行 Hopf 分岔分析。' },
        ],
      },
      {
        trackTitle: '应用与计算数学支撑',
        targetSite: ACM,
        summary: '覆盖能量法 Lax-Milgram 变分等价、三次样条梁弯曲、主应力特征值分解与摩擦 KKT 约束。',
        items: [
          { ...T.acm_lax_milgram, whyHelpful: '从泛函正交投影角度打通卡氏定理、图乘法与力法正则方程。' },
          { ...T.acm_qr_eig, whyHelpful: '三维莫尔圆主应力与多自由度振动模态归结为对称矩阵特征值。' },
          { ...T.acm_ortho_spline, whyHelpful: '三次样条二阶导能量极小化与欧拉-伯努利梁弯曲应变能完全同构。' },
        ],
      },
      {
        trackTitle: '数学物理与概率统计支撑',
        targetSite: MP,
        summary: '覆盖滑移单摆与旋转圆环分析力学压轴题，以及基础力学实验电测误差 FWL 回归分离。',
        items: [
          { ...T.mp_sliding_pend, whyHelpful: '拉格朗日方程加循环坐标消元与质心瞬心心算验算典范。' },
          { ...T.mp_rotating_hoop, whyHelpful: '旋转约束势能极值、固有频率与超临界失稳分岔经典真题。' },
          { ...T.ps_fwl_prob, whyHelpful: '直接支撑弯扭组合圆管电测布片通道隔离与误差最小二乘回归。' },
        ],
      },
    ];
  }
  return [];
}

export function getCrossSiteLinksForProblem(problemId: string, chapterId?: string): CrossSiteLinkItem[] {
  const exact = PROBLEM_LINKS[problemId];
  if (exact && exact.length > 0) return exact;
  if (chapterId) {
    return CHAPTER_LINKS[`${SITE_CONFIG.appId}:${chapterId}`] ?? [];
  }
  return [];
}

export function getCrossSiteLinksForCard(cardId: string, chapterId?: string): CrossSiteLinkItem[] {
  const exact = CARD_LINKS[`${SITE_CONFIG.appId}:${cardId}`];
  if (exact && exact.length > 0) return exact;
  if (chapterId) {
    return CHAPTER_LINKS[`${SITE_CONFIG.appId}:${chapterId}`] ?? [];
  }
  return [];
}

export function getCrossSiteLinksForMockQuestion(q: {
  relatedProblemId?: string;
  chapterId: string;
  stemMarkdown?: string;
  sourceLabel?: string;
}): CrossSiteLinkItem[] {
  if (q.relatedProblemId && PROBLEM_LINKS[q.relatedProblemId]) {
    return PROBLEM_LINKS[q.relatedProblemId];
  }
  const appId = SITE_CONFIG.appId;
  const hay = `${q.stemMarkdown ?? ''} ${q.sourceLabel ?? ''}`.toLowerCase();
  const base = CHAPTER_LINKS[`${appId}:${q.chapterId}`] ?? [];

  // Keyword sharpening for high-precision question-level matches
  if (appId === MP) {
    if (/ising|伊辛|mcmc|markov|转移矩阵|自旋/.test(hay)) {
      return [
        { ...T.ps_mgf_cosh, whyHelpful: '精确双曲余弦指数矩上界对应单自旋伊辛配分函数。' },
        { ...T.ps_doeblin, whyHelpful: 'Doeblin 全变差收缩刻画伊辛链的指数遍历与谱隙。' },
      ];
    }
    if (/black hole|黑洞|hawking|霍金|负热容|legendre|熵/.test(hay)) {
      return [
        { ...T.acm_lse_legendre, whyHelpful: 'Log-Sum-Exp 凸性与 Fenchel-Legendre 对偶严格解释负热容与系综不等价。' },
        { ...T.acm_wkb, whyHelpful: '半经典 WKB 穿隧公式直接用于霍金辐射谱推导。' },
      ];
    }
    if (/wkb|散射|scattering|born|玻恩|预解|resolvent|hardy/.test(hay)) {
      return [
        { ...T.ana_schrodinger_res, whyHelpful: '薛定谔预解紧扰动可逆性是量子散射 Lippmann-Schwinger 理论核心。' },
        { ...T.acm_wkb, whyHelpful: '半经典 WKB 连接公式与相移渐近计算汇总。' },
      ];
    }
    if (/不确定|uncertainty|谐振子|harmonic oscillator|高斯|gaussian/.test(hay)) {
      return [
        { ...T.ana_heisenberg, whyHelpful: 'Schwartz 空间 Heisenberg 不确定性不等式与高斯基态极值证明。' },
        { ...T.ana_bch, whyHelpful: '升降算符对易与指数展开依赖 BCH 恒等式。' },
      ];
    }
  } else if (appId === ZPY) {
    if (/欧拉|屈曲|压杆|失稳|buckling|临界荷载/.test(hay)) {
      return [
        { ...T.ana_sl, whyHelpful: '压杆屈曲方程配弹性边界严格属于自伴 Sturm–Liouville 特征值问题。' },
        { ...T.ana_duffing, whyHelpful: '大挠度 Elastica 屈曲后路径求解采用非线性保守 ODE 首次积分。' },
      ];
    }
    if (/莫尔圆|主应力|特征值|屈服|强度理论|von mises|tresca/.test(hay)) {
      return [
        { ...T.acm_qr_eig, whyHelpful: '三维主应力与莫尔圆半径本质为实对称应力张量的正交特征值分解。' },
        { ...T.acm_kkt, whyHelpful: 'Tresca 与 von Mises 屈服面均构成应力空间凸约束集合。' },
      ];
    }
    if (/应变|电测|电桥|实验|误差|回归|拟合/.test(hay)) {
      return [
        { ...T.ps_fwl_prob, whyHelpful: '电测组桥隔离弯扭通道对应线性模型的 FWL 分块正交投影。' },
        { ...T.ps_fisher, whyHelpful: '实验误差回归与方差下界由 MLE 与 Fisher 信息矩阵给出。' },
      ];
    }
  }
  return base;
}
