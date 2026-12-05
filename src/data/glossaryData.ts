export interface GlossaryEntry {
  termZh: string;
  termEn: string;
  symbol: string;
  signConvention: string;
  module: string;
}

export const BILINGUAL_GLOSSARY: GlossaryEntry[] = [
  {
    termZh: '静摩擦角与自锁',
    termEn: 'Friction Angle & Self-Locking',
    symbol: '$\\varphi_m = \\arctan \\mu_s$',
    signConvention: '全反力与法线夹角 $\\alpha \\le \\varphi_m$ 时自锁，切记 $F_s \\le \\mu_s N$ 仅临界滑动时取等号。',
    module: '模块 1 · 静力学',
  },
  {
    termZh: '科里奥利加速度',
    termEn: 'Coriolis Acceleration',
    symbol: '$\\mathbf{a}_C = 2\\boldsymbol{\\omega}_e \\times \\mathbf{v}_r$',
    signConvention: '牵连角速度 $\\boldsymbol{\\omega}_e$ 在前、相对速度 $\\mathbf{v}_r$ 在后；惯性力 $\\mathbf{F}_{IC} = -m\\mathbf{a}_C$ 反向。',
    module: '模块 2 · 运动学',
  },
  {
    termZh: '速度瞬心',
    termEn: 'Instantaneous Center of Zero Velocity (IC)',
    symbol: '$\\mathbf{v}_P = \\mathbf{0},\\; \\mathbf{a}_P \\ne \\mathbf{0}$',
    signConvention: '瞬心仅瞬时速度为零，向心加速度指向圆心 $a_P = \\omega^2 R$，切勿误把瞬心当加速度瞬心。',
    module: '模块 2 · 运动学',
  },
  {
    termZh: '第二类拉格朗日方程',
    termEn: "Lagrange's Equations of the Second Kind",
    symbol: '$\\frac{\\mathrm{d}}{\\mathrm{d}t}\\frac{\\partial L}{\\partial \\dot q_i} - \\frac{\\partial L}{\\partial q_i} = Q_i^{\\text{nc}}$',
    signConvention: '完整理想约束下约束力不入方程；广义势能 $V$ 取 $L = T - V$，稳定平衡判据 $V^{\'\'}(q_0) > 0$。',
    module: '模块 3 · 分析力学',
  },
  {
    termZh: '撞击中心',
    termEn: 'Center of Percussion',
    symbol: '$l_p = \\frac{J_O}{m d_C}$',
    signConvention: '冲量作用在距定轴 $l_p$ 处时，支座切向碰撞冲量为零；切忌对有固定铰链的刚体直接套动量守恒。',
    module: '模块 3 · 碰撞动力学',
  },
  {
    termZh: '剪力与弯矩正负号惯例',
    termEn: 'Shear Force & Bending Moment Sign Convention',
    symbol: '$\\frac{\\mathrm{d}F_S}{\\mathrm{d}x} = q(x),\\; \\frac{\\mathrm{d}M}{\\mathrm{d}x} = F_S(x)$',
    signConvention: '国内孙训方/刘鸿文教材惯例：剪力顺时针为正，弯矩使梁下侧受拉（向上凹）为正；与部分美版教材向下载荷符号相反。',
    module: '模块 4 · 弯曲变形',
  },
  {
    termZh: '莫尔应力圆与主应力',
    termEn: "Mohr's Circle & Principal Stresses",
    symbol: '$\\sigma_{1,2} = \\frac{\\sigma_x+\\sigma_y}{2} \\pm \\sqrt{\\left(\\frac{\\sigma_x-\\sigma_y}{2}\\right)^2+\\tau_{xy}^2}$',
    signConvention: '单元体转角 $\\theta$ 对应莫尔圆上 $2\\theta$；平面应力状态别忘了 $\\sigma_3 = 0$，当 $\\sigma_1,\\sigma_2$ 同号时 $\\tau_{\\max} = \\max(|\\sigma_1|,|\\sigma_2|)/2$。',
    module: '模块 5 · 应力状态',
  },
  {
    termZh: '第三/第四强度理论',
    termEn: 'Tresca & von Mises Yield Criteria',
    symbol: '$\\sigma_{r3}=\\sigma_1-\\sigma_3,\\; \\sigma_{r4}=\\sqrt{\\frac{1}{2}[(\\sigma_1-\\sigma_2)^2+(\\sigma_2-\\sigma_3)^2+(\\sigma_3-\\sigma_1)^2]}$',
    signConvention: '圆轴弯扭组合（$W_p = 2W$）速算：$M_{r3}=\\sqrt{M^2+T^2}$，$M_{r4}=\\sqrt{M^2+0.75T^2}$。',
    module: '模块 5 · 强度理论',
  },
  {
    termZh: '欧拉临界力与长度因数',
    termEn: 'Euler Buckling Load & Effective Length Factor',
    symbol: '$F_{\\mathrm{cr}} = \\frac{\\pi^2 E I}{(\\mu l)^2},\\; \\lambda = \\frac{\\mu l}{i}$',
    signConvention: '两端铰支 $\\mu=1$，一端固支一端自由 $\\mu=2$，一端固支一端铰支 $\\mu=0.7$，两端固支 $\\mu=0.5$；仅当 $\\lambda \\ge \\lambda_p$ 时适用。',
    module: '模块 5 · 压杆稳定',
  },
  {
    termZh: '卡氏第二定理与图乘法',
    termEn: "Castigliano's Second Theorem & Graph Multiplication",
    symbol: '$\\Delta_i = \\frac{\\partial U}{\\partial P_i} = \\int \\frac{M\\bar M}{EI}\\,\\mathrm{d}x = \\frac{\\Omega y_C}{EI}$',
    signConvention: '图乘法要求杆段 $EI$ 为常数、且取值 $y_C$ 必须取自直线段弯矩图（绝不可从抛物线图取形心纵标）。',
    module: '模块 6 · 能量法',
  },
  {
    termZh: '惠斯通电桥温度补偿',
    termEn: 'Wheatstone Bridge & Temperature Compensation',
    symbol: '$\\varepsilon_{\\text{读}} = \\varepsilon_1 - \\varepsilon_2 + \\varepsilon_3 - \\varepsilon_4$',
    signConvention: '相邻桥臂相减消温漂/消轴力，相对桥臂相加倍增灵敏度；纯扭转贴 $\\pm 45^\\circ$ 片、纯弯曲贴 $0^\\circ$ 上下对称片。',
    module: '模块 6 · 基础力学实验',
  },
  {
    termZh: '冲击动荷因数',
    termEn: 'Dynamic Impact Factor',
    symbol: '$K_d = 1 + \\sqrt{1 + \\frac{2h}{\\Delta_{\\mathrm{st}}}}$',
    signConvention: '突加载荷（$h = 0$）时 $K_d = 2$ 而非 $1$；水平冲击时无重力做功项，公式为 $K_d = \\sqrt{v^2/(g\\Delta_{\\mathrm{st}})}$。',
    module: '模块 6 · 动载荷',
  },
];
