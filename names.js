// English names for Shanghai districts and neighbourhoods; many have only a Chinese name in OpenStreetMap.
// Edit or add entries as 中文=English. Unlisted areas fall back to OpenStreetMap's own name.
const LIST = `黄浦区=Huangpu;徐汇区=Xuhui;长宁区=Changning;静安区=Jing'an;普陀区=Putuo;虹口区=Hongkou;杨浦区=Yangpu;闵行区=Minhang;宝山区=Baoshan;嘉定区=Jiading;浦东新区=Pudong;金山区=Jinshan;松江区=Songjiang;青浦区=Qingpu;奉贤区=Fengxian;崇明区=Chongming;崇明县=Chongming
吴淞街道=Wusong;友谊路街道=Youyi Road;张庙街道=Zhangmiao;大场镇=Dachang;高境镇=Gaojing;顾村镇=Gucun;罗店镇=Luodian;罗泾镇=Luojing;庙行镇=Miaohang;淞南镇=Songnan;杨行镇=Yanghang;月浦镇=Yuepu
北新泾街道=Beixinjing;程家桥街道=Chengjiaqiao;虹桥街道=Hongqiao;华阳路街道=Huayang Road;江苏路街道=Jiangsu Road;天山路街道=Tianshan Road;仙霞新村街道=Xianxia Xincun;新华路街道=Xinhua Road;周家桥街道=Zhoujiaqiao;新泾镇=Xinjing
堡镇=Buzhen;长兴镇=Changxing;城桥镇=Chengqiao;陈家镇=Chenjia;东平镇=Dongping;港西镇=Gangxi;港沿镇=Gangyan;建设镇=Jianshe;绿华镇=Lühua;庙镇=Miaozhen;三星镇=Sanxing;竖新镇=Shuxin;向化镇=Xianghua;新海镇=Xinhai;新河镇=Xinhe;中兴镇=Zhongxing;横沙乡=Hengsha;新村乡=Xincun
西渡街道=Xidu;奉浦街道=Fengpu;金海街道=Jinhai;奉城镇=Fengcheng;海湾镇=Haiwan;金汇镇=Jinhui;南桥镇=Nanqiao;青村镇=Qingcun;四团镇=Situan;柘林镇=Zhelin;庄行镇=Zhuanghang
广中路街道=Guangzhong Road;江湾镇街道=Jiangwan;嘉兴路街道=Jiaxing Road;凉城新村街道=Liangcheng Xincun;四川北路街道=North Sichuan Road;欧阳路街道=Ouyang Road;曲阳路街道=Quyang Road;提篮桥街道=Tilanqiao;北外滩街道=North Bund
半淞园路街道=Bansongyuan Road;淮海中路街道=Central Huaihai Road;打浦桥街道=Dapuqiao;南京东路街道=East Nanjing Road;外滩街道=The Bund;老西门街道=Laoximen;瑞金二路街道=Ruijin Second Road;五里桥街道=Wuliqiao;小东门街道=Xiaodongmen;豫园街道=Yuyuan
嘉定镇街道=Jiading Old Town;新成路街道=Xincheng Road;真新街道=Zhenxin;真新新村街道=Zhenxin;安亭镇=Anting;华亭镇=Huating;江桥镇=Jiangqiao;马陆镇=Malu;南翔镇=Nanxiang;外冈镇=Waigang;徐行镇=Xuhang
北站街道=Beizhan;宝山路街道=Baoshan Road;曹家渡街道=Caojiadu;大宁路街道=Daning Road;共和新路街道=Gonghexin Road;江宁路街道=Jiangning Road;静安寺街道=Jing'an Temple;临汾路街道=Linfen Road;彭浦新村街道=Pengpu Xincun;石门二路街道=Shimen Second Road;南京西路街道=West Nanjing Road;天目西路街道=West Tianmu Road;芷江西路街道=West Zhijiang Road;彭浦镇=Pengpu
石化街道=Shihua;漕泾镇=Caojing;枫泾镇=Fengjing;金山卫镇=Jinshanwei;廊下镇=Langxia;吕巷镇=Lüxiang;山阳镇=Shanyang;亭林镇=Tinglin;张堰镇=Zhangyan;朱泾镇=Zhujing
古美路街道=Gumei Road;古美街道=Gumei;江川路街道=Jiangchuan Road;浦锦街道=Pujin;新虹街道=Xinhong;虹桥镇=Hongqiao Town;华漕镇=Huacao;马桥镇=Maqiao;梅陇镇=Meilong;七宝镇=Qibao;浦江镇=Pujiang;吴泾镇=Wujing;莘庄镇=Xinzhuang;颛桥镇=Zhuanqiao
东明路街道=Dongming Road;花木街道=Huamu;沪东新村街道=Hudong Xincun;金杨新村街道=Jinyang Xincun;陆家嘴街道=Lujiazui;南码头路街道=Nanmatou Road;浦兴路街道=Puxing Road;上钢新村街道=Shanggang Xincun;塘桥街道=Tangqiao;潍坊新村街道=Weifang Xincun;洋泾街道=Yangjing;周家渡街道=Zhoujiadu;北蔡镇=Beicai;曹路镇=Caolu;川沙新镇=Chuansha;大团镇=Datuan;高东镇=Gaodong;高行镇=Gaohang;高桥镇=Gaoqiao;航头镇=Hangtou;合庆镇=Heqing;惠南镇=Huinan;金桥镇=Jinqiao;康桥镇=Kangqiao;老港镇=Laogang;南汇新城镇=Nanhui New City;泥城镇=Nicheng;三林镇=Sanlin;书院镇=Shuyuan;唐镇=Tangzhen;万祥镇=Wanxiang;新场镇=Xinchang;宣桥镇=Xuanqiao;张江镇=Zhangjiang;周浦镇=Zhoupu;祝桥镇=Zhuqiao
曹杨新村街道=Caoyang Xincun;长风新村街道=Changfeng Xincun;长寿路街道=Changshou Road;甘泉路街道=Ganquan Road;石泉路街道=Shiquan Road;万里街道=Wanli;宜川路街道=Yichuan Road;真如镇街道=Zhenru;长征镇=Changzheng;桃浦镇=Taopu
香花桥街道=Xianghuaqiao;夏阳街道=Xiayang;盈浦街道=Yingpu;白鹤镇=Baihe;重固镇=Chonggu;华新镇=Huaxin;金泽镇=Jinze;练塘镇=Liantang;徐泾镇=Xujing;赵巷镇=Zhaoxiang;朱家角镇=Zhujiajiao
方松街道=Fangsong;广富林街道=Guangfulin;九里亭街道=Jiuliting;永丰街道=Yongfeng;岳阳街道=Yueyang;中山街道=Zhongshan;车墩镇=Chedun;洞泾镇=Dongjing;九亭镇=Jiuting;泖港镇=Maogang;佘山镇=Sheshan;石湖荡镇=Shihudang;泗泾镇=Sijing;小昆山镇=Xiaokunshan;新浜镇=Xinbang;新桥镇=Xinqiao;叶榭镇=Yexie
漕河泾街道=Caohejing;长桥街道=Changqiao;枫林路街道=Fenglin Road;虹梅路街道=Hongmei Road;湖南路街道=Hunan Road;康健新村街道=Kangjian Xincun;凌云路街道=Lingyun Road;龙华街道=Longhua;田林街道=Tianlin;天平路街道=Tianping Road;斜土路街道=Xietu Road;徐家汇街道=Xujiahui;华泾镇=Huajing
长白新村街道=Changbai Xincun;大桥街道=Daqiao;定海路街道=Dinghai Road;江浦路街道=Jiangpu Road;控江路街道=Kongjiang Road;平凉路街道=Pingliang Road;四平路街道=Siping Road;五角场街道=Wujiaochang;新江湾城街道=New Jiangwan City;延吉新村街道=Yanji Xincun;殷行街道=Yinhang;长海路街道=Changhai Road`;
const NAMES = new Map(LIST.split(/[;\n]/).map(x => x.split('=')));
export const english = ({ name = '', zh = '' }) => NAMES.get(zh.trim()) || NAMES.get(name.trim())
  || (/[\u3400-\u9fff]/.test(name) ? name : name.replace(/ (Subdistrict|Sub-district|Town|New District|District)$/i, '')) || zh;
