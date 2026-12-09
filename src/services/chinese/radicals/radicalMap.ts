import { FULL_HSK_DATASET, ChineseWord } from '../chineseDataset';
import { RADICAL_BY_ID, KANGXI_RADICALS, RadicalEntry } from './radicalTable';

/**
 * Peta Hanzi → Radikal (terkurasi)
 * ────────────────────────────────
 * Mapping terverifikasi Makemeahanzi untuk seluruh 735 karakter unik dataset HSK 1–4.
 * Nilai = daftar nomor radikal Kangxi yang MEMBENTUK karakter (bukan hanya
 * radikal kamus utamanya), termasuk bentuk varian seperti 氵 (85 air),
 * 扌 (64 tangan), 忄 (61 hati), 艹 (140 rumput), 讠 (149 ucapan), dst.
 *
 * Konsekuensinya: karakter yang tersusun dari 2+ radikal terdeteksi oleh
 * SEMUA radikal pembentuknya — mis. 想 muncul di 木(75), 目(109), dan 心(61).
 * Entri yang tidak ada di dataset akan difilter otomatis saat build index.
 */
const RADICALS_FOR_HANZI: Record<string, number[]> = {
  爱: [87, 14, 29], 八: [12], 爸: [88], 杯: [75, 1], 子: [39, 6, 5, 1], 北: [21],
  京: [8, 30, 42], 本: [75, 1], 不: [1], 客: [40, 30, 34], 气: [84, 9], 菜: [140, 165, 87, 75],
  茶: [140, 9, 75], 吃: [30, 5], 出: [17, 45], 租: [115, 1, 130], 车: [159, 1, 5, 24], 打: [64, 1],
  电: [73, 5], 话: [149, 135], 大: [37, 1, 9], 的: [106, 20, 3], 脑: [74, 8, 17], 视: [147, 113],
  点: [86, 30], 都: [170, 125, 72], 多: [36], 少: [42, 4], 儿: [10, 4, 5], 二: [7, 1],
  饭: [184, 29, 27], 房: [63, 70], 间: [169, 72], 飞: [183], 机: [75, 16], 分: [18, 12],
  钟: [167, 2, 30], 高: [189, 8, 30, 13], 兴: [12, 42, 1], 个: [2, 9], 工: [48, 1, 2], 作: [9, 4, 1],
  狗: [94, 30, 20], 汉: [85, 29], 语: [149, 30], 好: [38, 39], 号: [30, 1], 喝: [30, 73, 72],
  和: [30, 115], 很: [60, 138], 后: [30], 面: [176], 回: [31, 30], 会: [9, 7, 28],
  几: [16, 4, 5], 家: [40, 152], 叫: [30, 2], 今: [9], 天: [37, 1], 九: [5, 4],
  开: [55, 1], 看: [109, 64], 见: [147, 13, 10], 课: [149, 75, 102], 块: [32, 37], 来: [75, 1, 12],
  老: [125, 21], 师: [50, 18, 1], 了: [6, 5], 冷: [15, 9], 里: [166, 102, 32], 六: [12, 8],
  妈: [38, 187], 吗: [30, 187], 买: [37, 5, 15], 猫: [94, 140, 102], 没: [85, 79], 什: [9, 24],
  么: [4, 28], 有: [130], 米: [119, 12, 75], 明: [72, 130], 名: [30, 36], 字: [39, 40],
  哪: [30, 170], 那: [170], 呢: [30, 44, 21], 能: [74, 28, 21], 你: [9, 42], 年: [51],
  女: [38], 朋: [130], 友: [29], 漂: [85, 113, 146], 亮: [8, 30, 14, 16], 苹: [140, 53, 51, 12],
  果: [75, 102], 七: [1, 5], 骑: [187, 37], 前: [18, 12, 1, 130], 请: [149, 174], 去: [28, 32],
  热: [86, 64], 人: [9], 认: [149, 9], 日: [72, 30, 1], 三: [1, 7], 商: [30, 8, 12, 13],
  店: [53, 30], 上: [1, 2], 午: [24, 4, 51], 谁: [149, 172], 十: [24, 1, 2], 时: [72, 41],
  候: [9, 111], 是: [72, 103], 书: [2], 水: [85, 6], 睡: [109, 32, 33], 觉: [147, 42, 14],
  说: [149, 10, 12], 四: [31, 10], 岁: [46, 36], 他: [9, 5], 她: [38, 5], 太: [37, 3],
  踢: [157, 72], 听: [30, 69], 同: [30, 16, 3], 学: [39, 42, 14], 喂: [30, 102, 1], 我: [62, 64],
  五: [7], 喜: [30, 33, 32], 欢: [76, 29], 下: [1, 25], 雨: [173, 50, 1], 夏: [35, 1, 132, 34],
  先: [10, 32], 生: [100, 1, 32], 现: [96, 147], 在: [32, 64], 想: [61, 109, 75], 小: [42, 6, 12],
  姐: [38, 1, 130], 写: [14, 1], 谢: [149, 41, 158], 星: [72, 100], 期: [130, 12, 99, 1], 习: [15],
  校: [75, 8], 一: [1], 衣: [145, 8], 服: [130, 26, 29], 医: [23, 111], 院: [170, 40],
  椅: [75, 37], 月: [130, 13, 7], 再: [13, 1, 32], 怎: [61, 4, 1], 样: [75, 123], 这: [162, 67],
  中: [2, 30], 国: [31, 96], 住: [9, 3, 96], 桌: [75, 24], 昨: [72, 4, 1], 坐: [32, 9],
  做: [9, 66], 影: [59, 72], 帮: [50, 170], 忙: [61, 8], 报: [64, 26, 29], 纸: [120, 83],
  比: [81, 21], 别: [18, 30, 19], 宾: [40, 12], 馆: [184, 40], 冰: [15, 85], 边: [162, 19],
  但: [9, 72, 1], 蛋: [142, 103], 糕: [119, 123, 86], 担: [64, 72, 1], 心: [61], 地: [32, 5],
  球: [96, 85, 1], 方: [70, 8], 健: [9, 54, 129], 康: [53, 171], 东: [1, 5, 42], 冬: [15, 34],
  动: [19, 7, 28], 物: [93, 20, 4], 短: [111, 151], 段: [79], 堆: [32, 172], 对: [41, 29],
  发: [29], 放: [66, 70], 万: [1], 为: [3, 19], 可: [30, 1], 以: [9],
  渴: [85, 73, 72], 快: [61, 37], 累: [120, 102], 解: [148, 18, 93], 绿: [120, 58, 85], 慢: [61, 72, 122, 29],
  帽: [50, 13, 72, 109], 门: [169, 3, 2], 包: [20, 5], 拿: [64, 30], 奶: [38, 4], 南: [24, 13, 12, 51],
  难: [29, 172], 内: [11, 13, 9], 容: [40, 150], 龄: [211, 9], 鸟: [196], 努: [19, 38, 29],
  力: [19, 4], 跑: [157, 20], 胖: [74, 24, 12, 93], 皮: [107, 66], 鞋: [177, 32], 便: [9, 73, 1],
  宜: [40, 1, 130], 票: [113, 146], 西: [146, 43, 31], 瓜: [97, 28], 其: [12, 99, 1], 实: [40, 37, 15],
  奇: [37, 30], 怪: [61, 32, 29], 起: [156, 49], 全: [11, 96], 部: [170, 30, 117], 却: [26, 28, 32],
  然: [86, 74, 94], 让: [149, 1], 情: [61, 174], 真: [109, 24, 1, 16], 易: [72, 20, 4], 如: [38, 30],
  伞: [9], 沙: [85, 42, 4], 拉: [64, 117], 超: [156, 30, 18], 市: [50, 8], 身: [158],
  体: [9, 75, 1], 声: [33], 音: [180, 117, 72], 世: [1, 55], 界: [102, 9], 叔: [29, 1, 42],
  数: [66, 38, 119], 刷: [18, 44, 50], 双: [29], 床: [53, 75], 虽: [142, 30], 阳: [170, 72],
  特: [93, 41, 32], 疼: [104, 15, 34], 提: [64, 72, 103], 育: [74, 8, 28], 题: [181, 72, 103], 足: [157, 30],
  安: [40, 38], 静: [174, 6, 58], 最: [73, 72, 29, 128], 新: [69, 117, 1, 42], 鲜: [195, 123], 洗: [85, 10, 32],
  信: [9, 149], 行: [144, 60, 7, 1], 李: [75, 39], 箱: [118, 109, 75], 熊: [86, 74, 28, 21], 需: [173, 126],
  要: [146, 38], 眼: [109, 138], 睛: [109, 174], 颜: [181, 59], 色: [139], 光: [10, 42, 43],
  求: [85, 1], 邀: [162, 66, 106, 70], 爷: [88, 26], 定: [40, 103], 已: [49], 经: [120, 48],
  意: [61, 180], 思: [61, 102], 因: [31, 37], 乐: [4, 42], 银: [167, 138], 越: [156, 62],
  运: [162, 7, 28], 站: [117, 30], 长: [168, 1], 找: [64, 62], 到: [18, 133], 照: [86, 72],
  相: [109, 75], 片: [91], 着: [109, 123], 正: [77, 1], 确: [112, 148], 知: [111, 30],
  道: [162, 185], 准: [15, 172], 备: [34, 102], 自: [132, 109], 总: [61, 12, 30], 阿: [170, 30],
  姨: [38, 37, 57], 消: [85, 74, 42], 息: [61, 132], 近: [162, 69], 远: [162, 10, 7], 晴: [72, 174],
  阴: [170, 130], 考: [125, 1], 试: [149, 56, 48], 复: [35, 9, 72, 34], 预: [181, 6], 办: [19, 12],
  公: [12, 28], 室: [40, 133], 差: [48, 123], 班: [96, 18], 顾: [181, 27], 也: [5],
  许: [149, 24, 4, 51], 直: [109, 24, 1], 或: [62, 30, 1], 者: [125, 72], 手: [64], 遍: [162, 63],
  练: [120, 75, 12], 借: [9, 72], 还: [162, 1], 啊: [30, 170], 矮: [111, 38, 115], 把: [64],
  白: [106, 72], 事: [6, 1, 30, 58], 半: [24, 12, 93], 法: [85, 28, 32], 饱: [184, 20], 极: [75, 29],
  被: [145, 107], 鼻: [209, 132, 102], 较: [159, 8], 笔: [118, 82], 记: [149, 49], 必: [61, 4],
  须: [59, 181], 变: [29, 8], 化: [21, 9], 舒: [135, 9, 6], 散: [66, 74], 步: [77],
  产: [8, 12, 27], 城: [32, 62], 常: [50, 42, 13, 30], 场: [32, 20, 4], 合: [30, 9, 1], 成: [62, 1],
  功: [19, 48], 诚: [149, 62], 乘: [4, 115, 21], 程: [115, 30, 96], 序: [53, 6], 迟: [162, 44, 5],
  除: [170, 9], 船: [137, 16, 30], 春: [72], 词: [149, 30], 典: [12, 73, 2], 聪: [128, 61, 12, 30],
  算: [118, 12, 109, 1], 概: [75, 71], 处: [34, 25], 得: [60, 72, 1, 41], 灯: [86, 1], 址: [32, 77],
  铁: [167, 37, 4], 图: [31, 15, 34], 歉: [76, 12, 58, 115], 重: [166, 24, 4], 懂: [61, 140], 读: [149, 24],
  堵: [32, 125, 72], 饿: [184, 62, 64], 而: [126], 且: [1, 130], 耳: [128, 7], 朵: [75, 16],
  翻: [124, 102, 119], 译: [149], 风: [182, 16, 4], 景: [72, 8, 30, 42], 付: [9, 41], 款: [76, 33, 113],
  附: [170, 9, 41], 杂: [75, 5, 4], 该: [149, 8], 改: [66, 49], 赶: [156, 51], 感: [61, 30, 1],
  冒: [13, 72, 109], 刚: [18, 13], 才: [64], 各: [30, 34], 根: [75, 138], 据: [64, 63],
  跟: [157, 138], 更: [73, 1, 4], 厂: [27], 共: [12, 55, 1], 够: [36, 30, 20], 姑: [38, 30, 24],
  故: [66, 30, 24], 刮: [18, 135], 首: [185, 12, 132], 惯: [61, 154, 80], 海: [85, 80], 军: [159, 14],
  害: [40, 2, 30], 羞: [123, 1, 18, 7], 汗: [85, 51], 香: [186, 115, 72], 蕉: [140, 86, 172], 像: [9, 152, 30],
  醉: [164, 24, 8], 盒: [108, 30], 黑: [203, 86], 护: [64, 63], 士: [33], 画: [102, 1, 17],
  坏: [32, 1], 迎: [162, 26, 21], 环: [96, 1], 境: [32, 117, 180, 10], 黄: [201, 102, 12], 河: [85, 30],
  婚: [38, 72, 83], 礼: [113, 5], 乎: [4, 12], 集: [172, 75], 挤: [64, 210], 计: [149, 24],
  划: [18, 62], 忆: [61, 5], 技: [64, 65], 术: [75, 3], 继: [120, 119], 续: [120, 24],
  庭: [53, 54], 价: [9], 格: [75, 30, 34], 坚: [32, 29], 持: [64, 41, 32], 简: [118, 169, 72],
  交: [8, 12, 4], 流: [85, 47, 8, 28], 郊: [170, 8], 区: [23, 4], 教: [66, 39, 125], 节: [140],
  目: [109, 30, 7], 结: [120, 30, 33], 束: [75, 30], 决: [15, 37], 释: [165], 紧: [120, 29],
  进: [162, 7], 度: [53, 55, 1, 29], 过: [162, 41], 理: [96, 166], 验: [187, 9, 42, 1], 久: [4, 20],
  句: [30, 20], 绝: [120, 139], 咳: [30, 8], 嗽: [30, 76], 空: [116, 48], 苦: [140, 30, 24],
  裤: [145, 53, 159], 筷: [118, 61], 蓝: [140, 108], 虎: [141, 16], 离: [114, 8, 17], 历: [27, 19],
  史: [30, 4], 脸: [74, 9, 42, 1], 两: [1, 13, 9], 落: [140, 85], 律: [60, 129], 马: [187, 1],
  路: [157, 30, 34], 满: [85, 140, 1, 13], 每: [80], 霓: [173, 10, 134], 虹: [142, 48], 轻: [159, 29, 48],
  爬: [87], 山: [46, 17, 2], 盘: [108, 137], 普: [72, 1, 12], 通: [162, 101], 铅: [167, 16, 30],
  千: [24, 4], 巧: [48, 1], 清: [85, 174], 楚: [75, 103], 秋: [115, 86], 裙: [145, 30],
  伤: [9, 19], 深: [85, 122, 75], 傅: [9, 41], 瘦: [104, 29, 134, 2], 牙: [92], 甜: [99, 135],
  条: [75, 34], 跳: [157, 10], 舞: [136, 86], 头: [37, 15], 突: [116, 94], 腿: [74, 162, 138],
  完: [40, 10, 7], 碗: [112, 40], 忘: [61, 8], 位: [9, 117], 文: [67, 8, 4], 警: [149, 66],
  察: [40, 113, 74, 41], 向: [30], 闻: [169, 128], 姓: [38, 100], 周: [30, 13, 32], 末: [75, 1],
  幸: [51, 32, 12], 趣: [156, 29, 128], 选: [162, 10, 32], 择: [64], 雪: [173, 58], 花: [140, 21, 9],
  般: [137, 79], 应: [53, 42, 1], 响: [30], 用: [101, 13], 排: [64, 175], 按: [64, 40, 38],
  保: [9, 30, 75], 证: [149, 77, 1], 抱: [64, 20], 毕: [81, 24], 业: [1], 标: [75, 113],
  表: [145, 82], 达: [162, 37], 演: [85, 40, 1, 12], 扬: [64, 72], 并: [51, 12, 55, 1], 管: [118, 40],
  仅: [9, 29], 材: [75, 64], 料: [68, 119], 参: [28, 37, 59], 观: [147, 29], 加: [19, 30],
  惊: [61, 8, 30, 42], 厨: [27, 151, 41], 窗: [116, 31, 34], 户: [63, 3, 44], 从: [9], 粗: [119, 1, 130],
  答: [118, 30], 案: [75, 40, 38], 扰: [64, 43, 3], 印: [26], 折: [64, 69], 招: [64, 30, 18],
  呼: [30, 4, 12], 约: [120, 20, 3], 戴: [62, 24, 102], 当: [42, 58], 导: [41, 5], 游: [85, 70, 39],
  底: [53, 83, 3], 登: [105, 151], 牌: [91, 24, 106], 低: [9, 83, 3], 调: [149, 30, 13, 32], 查: [75, 72, 1],
  掉: [64, 24], 丢: [1, 96, 28], 肚: [74, 32], 于: [7, 6], 童: [117, 166], 展: [44, 145],
  烦: [86, 181], 恼: [61, 8, 17], 反: [29, 27], 弃: [55, 8, 28], 暑: [72, 125], 假: [9, 29],
  松: [75, 12, 28], 份: [9, 18, 12], 丰: [2, 1, 7], 富: [40, 102, 1, 30], 否: [30, 1], 则: [18, 154],
  符: [118, 9, 41], 负: [154], 责: [154], 干: [24, 1], 敢: [66, 128], 资: [154, 76, 15],
  购: [154, 20, 28], 估: [9, 30, 24], 鼓: [207, 33, 32, 30], 励: [19, 27], 挂: [64, 32], 关: [12, 37, 1],
  键: [167, 54, 129], 众: [9], 广: [53, 3, 27], 告: [30, 93], 逛: [162, 94, 96], 规: [147, 37, 1],
  际: [170, 113], 汁: [85, 24], 洋: [85, 123], 寒: [40], 航: [137, 8, 16], 码: [112, 187],
  适: [162, 135], 悔: [61, 80], 厚: [27, 72, 39], 互: [7], 联: [128, 12], 网: [122, 13, 4],
  怀: [61, 1], 疑: [103, 21, 111], 活: [85, 135], 泼: [85, 29], 获: [140, 94], 积: [115, 30, 12],
  基: [32, 12, 99, 1], 础: [112, 17, 45], 激: [85, 66, 106, 70], 及: [29], 即: [26], 使: [9, 30],
  既: [71], 寄: [40, 37], 具: [12, 109, 1], 减: [15, 30, 1], 肥: [74], 建: [54, 129],
  议: [149, 4, 3], 将: [90, 36, 41], 降: [170, 34], 骄: [187, 37], 傲: [9, 66], 饺: [184, 8],
  授: [64, 29, 87, 14], 接: [64, 38, 160], 受: [29, 87, 14], 尽: [44, 5, 15], 张: [57, 168], 禁: [113, 75],
  止: [77, 1, 2], 济: [85, 210], 精: [119, 174], 彩: [59, 165, 87, 75], 竞: [117, 10, 30], 争: [6, 58],
  竟: [117, 180, 10], 镜: [167, 117, 180, 10], 究: [116, 5, 4], 举: [3, 12, 42, 1], 拒: [64, 22], 距: [157, 22],
  聚: [128, 29, 4], 玩: [96, 10, 7], 笑: [118, 37, 4], 虑: [61, 141], 科: [115, 68], 棵: [75, 102],
  怜: [61, 9], 惜: [61, 72], 厅: [27, 1], 肯: [74, 77], 恐: [61, 48], 怕: [61, 106],
  困: [31, 75], 扩: [64, 53], 垃: [32, 117], 圾: [32, 29], 桶: [75, 101], 辣: [160, 75, 30],
  懒: [61, 154], 浪: [85, 138, 3], 费: [154, 57, 2], 貌: [153, 106, 10], 厉: [27, 1], 例: [9, 18, 78],
  系: [120, 4], 连: [162, 159], 凉: [15, 8, 30, 42], 聊: [128, 26], 另: [30, 19], 外: [36, 25],
  留: [102, 26], 利: [18, 115], 麻: [200, 53, 75], 免: [10, 30], 民: [83, 5, 62], 族: [70, 111],
  耐: [126, 41], 偶: [9, 114, 72], 尔: [42], 判: [18, 24, 12, 93], 断: [69, 119], 平: [53, 51, 12],
  批: [64, 81], 评: [149, 53, 51, 12], 社: [113, 32], 勇: [101, 19], 爪: [87],
};

// ── Derived indexes (built once, lazily) ──────────────────────────────────

export interface HanziRadicalMatch {
  hanzi: string;
  pinyin: string;
  meanings: string[];
  hskLevel: number;
  /** Radikal-radikal pembentuk karakter ini (nomor Kangxi). */
  radicalIds: number[];
  /** Info kata lengkap dari dataset (bisa multi-karakter, mis. 妈妈). */
  words: ChineseWord[];
}

interface RadicalIndex {
  /** radicalId → hanzi matches (urut HSK lalu urutan dataset) */
  byRadical: Map<number, HanziRadicalMatch[]>;
  /** char → radical entries */
  radicalsOf: Map<string, RadicalEntry[]>;
  /** char → words (kata dataset yang memuat char) */
  wordsOf: Map<string, ChineseWord[]>;
  /** normalized pinyin + meaning → matches */
  searchList: { match: HanziRadicalMatch; normPinyin: string; meaning: string }[];
}

let _index: RadicalIndex | null = null;

function stripTone(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '');
}

function buildIndex(): RadicalIndex {
  const byRadical = new Map<number, HanziRadicalMatch[]>();
  const radicalsOf = new Map<string, RadicalEntry[]>();
  const wordsOf = new Map<string, ChineseWord[]>();
  const searchList: RadicalIndex['searchList'] = [];
  const seen = new Set<string>();

  for (const word of FULL_HSK_DATASET) {
    for (const char of word.hanzi) {
      if (!/[\u4e00-\u9fff]/.test(char)) continue;
      const radicalIds = RADICALS_FOR_HANZI[char];
      if (!radicalIds) continue;

      const entries: RadicalEntry[] = [];
      for (const rid of radicalIds) {
        const entry = RADICAL_BY_ID.get(rid);
        if (!entry) continue;
        entries.push(entry);
        let list = byRadical.get(rid);
        if (!list) {
          list = [];
          byRadical.set(rid, list);
        }
        let match = list.find((m) => m.hanzi === char);
        if (!match) {
          match = { hanzi: char, pinyin: '', meanings: [], hskLevel: word.hskLevel, radicalIds: [], words: [] };
          list.push(match);
        }
        if (word.hskLevel < match.hskLevel) match.hskLevel = word.hskLevel;
        if (word.pinyin && !match.pinyin) match.pinyin = word.pinyin;
        if (!match.words.some((w) => w.id === word.id)) match.words.push(word);
      }
      if (entries.length === 0) continue;
      radicalsOf.set(char, entries);

      const key = char;
      if (!seen.has(key)) {
        seen.add(key);
        const words = wordsOf.get(char) || [];
        words.push(word);
        wordsOf.set(char, words);
        const pinyin = word.pinyin || '';
        const meanings = word.meanings.length > 0 ? word.meanings : [''];
        searchList.push({
          match: {
            hanzi: char,
            pinyin,
            meanings,
            hskLevel: word.hskLevel,
            radicalIds: entries.map((e) => e.id),
            words,
          },
          normPinyin: stripTone(pinyin),
          meaning: meanings.join(' ').toLowerCase(),
        });
      }
    }
  }

  // Urutkan hanzi per radikal: HSK terkecil dulu, lalu abjad pinyin (tanpa nada)
  for (const list of byRadical.values()) {
    list.sort(
      (a, b) =>
        a.hskLevel - b.hskLevel || stripTone(a.pinyin).localeCompare(stripTone(b.pinyin))
    );
  }

  return { byRadical, radicalsOf, wordsOf, searchList };
}

function getIndex(): RadicalIndex {
  if (!_index) _index = buildIndex();
  return _index;
}

// ── Public API ────────────────────────────────────────────────────────────

/** Semua hanzi dataset yang memakai radikal tertentu. */
export function getHanziForRadical(radicalId: number): HanziRadicalMatch[] {
  return getIndex().byRadical.get(radicalId) || [];
}

/** Jumlah hanzi untuk tiap radikal (untuk badge angka di grid indeks). */
export function getRadicalHanziCount(radicalId: number): number {
  return (getIndex().byRadical.get(radicalId) || []).length;
}

/** Radikal-radikal pembentuk satu karakter (untuk panel detail). */
export function findRadicalsForHanzi(char: string): RadicalEntry[] {
  return getIndex().radicalsOf.get(char) || [];
}

/** Kata-kata dataset yang memuat karakter ini. */
export function getWordsContaining(char: string): ChineseWord[] {
  return getIndex().wordsOf.get(char) || [];
}

export interface ExampleSentence {
  hanzi: string;
  pinyin: string;
  meaning: string;
}

/**
 * Kalimat contoh terbaik untuk satu karakter.
 * Prioritas: kata yang TEPAT berisi karakter ini sebagai kata mandiri
 * (mis. 你 → 你), jika tidak ada, kata pertama yang memuatnya (mis. 么 → 什么).
 */
export function getExampleSentence(char: string): ExampleSentence | null {
  const words = getIndex().wordsOf.get(char) || [];
  const word = words.find((w) => w.hanzi === char) || words[0];
  const s = word?.exampleSentences?.[0];
  return s ? { hanzi: s.hanzi, pinyin: s.pinyin, meaning: s.meaning } : null;
}

export interface RadicalSearchResult {
  /** Radikal yang cocok dengan query (nomor / karakter / arti). */
  radicals: RadicalEntry[];
  /** Hanzi yang cocok dengan query (pinyin / arti Indonesia / karakter). */
  hanziMatches: HanziRadicalMatch[];
}

/** Search dua arah: radikal ↔ hanzi/pinyin/arti. */
export function searchRadicals(rawQuery: string): RadicalSearchResult {
  const q = rawQuery.trim();
  if (!q) return { radicals: [], hanziMatches: [] };
  const idx = getIndex();
  const qNorm = stripTone(q);
  const qLower = q.toLowerCase();

  // 1. Cocokkan radikal: nomor Kangxi, bentuk/varian, arti
  const radicals: RadicalEntry[] = [];
  for (const r of KANGXI_RADICALS) {
    if (
      String(r.id) === q ||
      r.radical.includes(q) ||
      r.variants.some((v) => v.includes(q)) ||
      r.meaning.toLowerCase().includes(qLower) ||
      stripTone(r.pinyin).startsWith(qNorm)
    ) {
      radicals.push(r);
    }
  }

  // 2. Cocokkan hanzi: karakter, pinyin (tonal bebas), arti Indonesia
  const hanziMatches: HanziRadicalMatch[] = [];
  const seen = new Set<string>();
  for (const item of idx.searchList) {
    if (
      item.match.hanzi.includes(q) ||
      (qNorm.length >= 1 && item.normPinyin.startsWith(qNorm)) ||
      item.meaning.includes(qLower)
    ) {
      if (!seen.has(item.match.hanzi)) {
        seen.add(item.match.hanzi);
        hanziMatches.push(item.match);
      }
    }
  }
  hanziMatches.sort((a, b) => a.hskLevel - b.hskLevel);

  return { radicals, hanziMatches: hanziMatches.slice(0, 60) };
}

export interface RadicalStats {
  totalRadicals: number;
  mappedHanzi: number;
  multiRadicalHanzi: number;
}

/** Statistik kecil untuk header view. */
export function getRadicalStats(): RadicalStats {
  const idx = getIndex();
  let multi = 0;
  for (const entries of idx.radicalsOf.values()) {
    if (entries.length > 1) multi += 1;
  }
  return {
    totalRadicals: 214,
    mappedHanzi: idx.radicalsOf.size,
    multiRadicalHanzi: multi,
  };
}
