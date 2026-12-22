# 迎风 / Windward

Cairvo Studio 自带的三个独立示例镜头，用内置 image_gen 分别生成，项目库仅加载 640 × 360 的 AVIF 预览。MultiRAG 服务端在 `api/media/windward/` 随包提供 JPEG 原片。没有采用用户图库、凭据或真实项目记录。示例只在用户选择创建示例工程后复制进该项目，标题、构图和声音独立可编。以下为生成时的完整提示。

## [远景](./windward-1.avif)

An original film frame for the short "Windward", a sweeping anamorphic establishing shot on a clear misty ocean off a remote volcanic island. One tiny black sailboat with exactly ONE very tall vermilion triangular sail filled by wind, on the right third at x=69%, cutting a thin wake in luminous petrol teal water. Sail stands out boldly against pale sea mist between layered dark basalt cliffs. Its height on screen just under a third of the whole image. Sunrise behind clouds in the upper right catches the rust-red cloth and traces a long silver path on the sea. The left third is a single dark out-of-focus foreground cliff tapering to the center with negative space for an editorial title that I will add later. Warm ivory sky, cool saturated mineral aquamarine ocean and near-black peaks, deep layers of sea spray, quiet and epic. Sophisticated analog 35mm adventure film still, natural light, crisp material detail, subtle silver grain and halation, carefully art directed like an award-winning travel photograph. Full bleed landscape widescreen 16:9 image, NO text, lettering, graphics, people, borders, black bars or watermark. Not an illustration.

## [特写](./windward-2.avif)

An original film frame for "Windward". Extreme close detail at the bow of a tiny black wooden sailboat. A huge luminous vermilion triangular sail fills the left two-thirds with sweeping curved diagonal rust red folds, woven ripstop fibers and seam stitching backlit by low warm ivory sunlight. One taut nautical line. Tiny white salt spray suspended above the glimmering mineral teal sea, a soft, distant almost-black volcanic island silhouette and a sliver of silver sky on the right. Immersive viewpoint right on deck looking across the water, wind in the sail, tangible textures, precisely focused naturalism, dreamy bokeh deep background. Refined 35mm anamorphic maritime adventure film photography, analog halation and restrained silver grain, sophisticated deep warm red color grade with cool turquoise shadows. Landscape widescreen 16:9 full bleed single photograph. No people, text, logo, letters, UI, watermark or black bars.

## [俯拍](./windward-3.avif)

The closing frame of an original short film "Windward". Perfectly vertical top-down aerial photograph high above the sea. One small black sailboat moving diagonally toward upper right with a single rich vermilion triangular red sail, a clean long white V wake. Center of frame. Its length 15 percent of image. It is navigating a narrow gap between two nearly black, jagged basalt reefs at opposite edges. Jade, deep petrol teal, vivid translucent aquamarine water, white lace sea foam swirling on the rocks, emerging into open ocean. Exquisite sunlight on ripples. Pure graphic composition, play of scale. Precise natural maritime aerial photography with filmic depth, understated cinematic 35mm analog grain, feels like the ending shot of an arthouse adventure film. Landscape widescreen 16:9, full bleed to edges, no sky, no people, no type, watermark, text, graphics, symbols or bars.

## [岚 · 巡星使 3D](./lan-1.glb)

Web 仓的 GLB 用于离线回归测试，不随 Web 构建分发。未配置生产角色时，片场从 MultiRAG 的项目接口 `GET /api/v1/creative/projects/{project_id}/samples/lan/1/model` 获取相同版本的练习模型。登记过的角色走独立授权接口，两者均在加载前核对摘要。

`lan/1` 是 Studio 角色表演用的成年原创角色。以米为单位，Y 轴向上，正面朝 +Z，左右按角色自身确定。52 根人形与手指关节外加两段马尾和两段披帛，局部旋转以放松的 A 姿为基准。21 组蒙皮网格共享一套逆绑定矩阵。名称以 Plate 和 Banner 结尾的网格分别组成整套外甲和披帛。离线造型包括衣甲、腰封、发束、眼部、珠饰、星纹和靴甲。无外链纹理、脚本或预录视频。

身体底网、体型目标及基础人形权重采用 [MakeHuman Community / MPFB2 的 CC0 数据](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md#c-the-license-for-the-bundled-assets)。没有打包或运行插件代码。资源包含 69,240 个顶点和 134,132 个三角形，Khronos glTF Validator 零错误和零警告。内容标识 `85d32a80cdf3f35c09e657d19e76a9ea401c34b8bf18ff30e8775915b2dbfeef`。角色拓扑或关节静置位置发生不兼容变更时应保留旧资产并升版，避免既有镜头静默改变。
