// Short usage notes for reading. Only apply the series glossary to its own books.
const names={
 Harry:'哈利',Potter:'波特（姓氏）',Potters:'波特一家',Ron:'罗恩',Ronald:'罗纳德',
 Hermione:'赫敏',Granger:'格兰杰',Weasley:'韦斯莱',Weasleys:'韦斯莱一家',Ginny:'金妮',
 Fred:'弗雷德',George:'乔治',Percy:'珀西',Bill:'比尔',Arthur:'亚瑟',Molly:'莫丽',Charlie:'查理',
 Dumbledore:'邓布利多',Albus:'阿不思',Aberforth:'阿不福思',Hagrid:'海格',Rubeus:'鲁伯',
 McGonagall:'麦格',Minerva:'米勒娃',Snape:'斯内普',Severus:'西弗勒斯',Voldemort:'伏地魔',
 Riddle:'里德尔',Tom:'汤姆',Malfoy:'马尔福',Malfoys:'马尔福一家',Draco:'德拉科',Lucius:'卢修斯',
 Narcissa:'纳西莎',Neville:'纳威',Longbottom:'隆巴顿',Luna:'卢娜',Lovegood:'洛夫古德',
 Sirius:'小天狼星',Black:'布莱克（姓氏）',Lupin:'卢平',Remus:'莱姆斯',James:'詹姆',Lily:'莉莉',
 Dursley:'德思礼',Dursleys:'德思礼一家',Dudley:'达力',Vernon:'弗农',Petunia:'佩妮',Marge:'玛姬',
 Hedwig:'海德薇',Crookshanks:'克鲁克山',Scabbers:'斑斑',Buckbeak:'巴克比克',Fang:'牙牙',
 Dobby:'多比',Kreacher:'克利切',Winky:'闪闪',Griphook:'拉环',Peeves:'皮皮鬼',Moody:'穆迪',
 'Mad-Eye':'疯眼汉',Tonks:'唐克斯',Umbridge:'乌姆里奇',Fudge:'福吉',Slughorn:'斯拉格霍恩',
 Filch:'费尔奇',Flitwick:'弗立维',Trelawney:'特里劳妮',Pomfrey:'庞弗雷',Lockhart:'洛哈特',
 Ollivander:'奥利凡德',Quirrell:'奇洛',Goyle:'高尔',Crabbe:'克拉布',Cho:'秋',Chang:'张',
 Cedric:'塞德里克',Diggory:'迪戈里',Fleur:'芙蓉',Krum:'克鲁姆',Crouch:'克劳奇',Bagman:'巴格曼',
 Karkaroff:'卡卡洛夫',Dean:'迪安',Seamus:'西莫',Bellatrix:'贝拉特里克斯',Lestrange:'莱斯特兰奇',
 Wormtail:'虫尾巴',Pettigrew:'佩迪鲁',Rita:'丽塔',Skeeter:'斯基特',
 Rosmerta:'罗斯默塔',Aragog:'阿拉戈克',Gregorovitch:'格里戈维奇',Cattermole:'卡特莫尔',
 Zabini:'扎比尼',Creevey:'克里维',Pigwidgeon:'小猪（罗恩的猫头鹰）',Patil:'佩蒂尔',
 Dolohov:'多洛霍夫',Nagini:'纳吉尼',Flamel:'勒梅',Jorkins:'乔金斯',Dedalus:'德达洛',
 Honeydukes:'蜂蜜公爵糖果店',Grunnings:'格朗宁公司',Blotts:'用于 Flourish and Blotts，指丽痕书店',
 Wizengamot:'威森加摩（巫师法庭）',Floo:'飞路，常见于 Floo Powder（飞路粉）',
 Bagshot:'巴沙特',Dippet:'迪佩特',Rookwood:'卢克伍德',Spinnet:'斯平内特',Marvolo:'马沃罗',
 Carrow:'卡罗',Carrows:'卡罗兄妹',Amycus:'阿米库斯',Pince:'平斯',Shacklebolt:'沙克尔',
 Magorian:'玛格瑞',Romilda:'罗米达',Elphias:'埃菲亚斯',Scabior:'斯卡比奥',Sibyll:'西比尔',
 'Finch-Fletchley':'芬列里',Harrys:'多个“哈利”',Peakes:'珀克斯',Gaunts:'冈特一家',
 Imperius:'用于 Imperius Curse，指夺魂咒',Felicis:'用于 Felix Felicis，指福灵剂',
 Expecto:'用于 Expecto Patronum，指召唤守护神的咒语',Deluminator:'熄灯器','Put-Outer':'熄灯器',
 Xenophilius:'谢诺菲留斯',Borgin:'博金',Bathilda:'巴希达',McLaggen:'麦克拉根',Morfin:'莫芬',
 Grawp:'格洛普',Godric:'戈德里克',Nigellus:'奈杰勒斯',Yaxley:'亚克斯利','Grubbly-Plank':'格拉普兰',
 Hogwarts:'霍格沃茨魔法学校',Gryffindor:'格兰芬多学院',Slytherin:'斯莱特林学院',
 Hufflepuff:'赫奇帕奇学院',Ravenclaw:'拉文克劳学院',Azkaban:'阿兹卡班（巫师监狱）',
 Hogsmeade:'霍格莫德村',Gringotts:'古灵阁（巫师银行）',Diagon:'用于 Diagon Alley，指对角巷',
 Grimmauld:'用于 Grimmauld Place，指格里莫广场',Durmstrang:'德姆斯特朗魔法学校',Beauxbatons:'布斯巴顿魔法学校',
 Triwizard:'三强的，常见于 Triwizard Tournament（三强争霸赛）',Firebolt:'火弩箭（飞天扫帚）',
 Snitch:'金色飞贼（魁地奇比赛用球）',Seeker:'找球手',Keeper:'守门员'
};
const named=new Map(Object.entries(names).map(([name,zh])=>[name.toLowerCase(),zh]));
const magical=new Map(Object.entries({
 'you-know-who':'神秘人（对伏地魔的避讳称呼）','he-who-must-not-be-named':'那个连名字都不能提的人，指伏地魔',
 muggle:'麻瓜，指没有魔法能力的普通人',muggleborn:'麻瓜出身的巫师','muggle-born':'麻瓜出身的',
 mudblood:'“泥巴种”，书中对麻瓜出身巫师的侮辱性称呼',dementor:'摄魂怪',horcrux:'魂器',
 'house-elf':'家养小精灵','house-elves':'家养小精灵（复数）',pensieve:'冥想盆',auror:'傲罗',
 quidditch:'魁地奇（骑飞天扫帚进行的球类运动）',quaffle:'鬼飞球',bludger:'游走球',butterbeer:'黄油啤酒',
 wizard:'男巫，巫师',witch:'女巫',wand:'魔杖',spell:'咒语，魔法',wandless:'不用魔杖的',
 galleon:'金加隆（巫师货币）',knut:'铜纳特（巫师货币）',broomstick:'扫帚，飞天扫帚',
 patronus:'守护神',boggart:'博格特',animagus:'阿尼马格斯',apparition:'幻影移形',polyjuice:'复方汤剂的',
 occlumency:'大脑封闭术',legilimency:'摄神取念术',apparate:'幻影显形',apparated:'幻影显形（过去式或过去分词）',
 disapparate:'幻影移形离开',disapparated:'幻影移形离开（过去式或过去分词）',portkey:'门钥匙',
 veela:'媚娃',parseltongue:'蛇佬腔（蛇语）',thestral:'夜骐',merpeople:'人鱼族',skrewt:'炸尾螺',
 'potion-making':'魔药制作','owl-free':'没有猫头鹰的',undursleyish:'不符合德思礼一家作风的',
 cruciatus:'用于 Cruciatus Curse，指钻心咒',avada:'用于 Avada Kedavra，指索命咒',
 kedavra:'用于 Avada Kedavra，指索命咒',patronum:'用于 Expecto Patronum，指守护神',
 'secret-keeper':'保密人',inferi:'阴尸（复数）','blast-ended':'尾部能喷火的，常用于炸尾螺的名称',
 wandlight:'魔杖发出的光',sneakoscope:'窥镜（用于发出警示的魔法器具）',wandmaker:'魔杖制作师',
 spellbook:'咒语书',omnioculars:'全景望远镜',apparating:'正在幻影显形，或指幻影显形这一行为',
 expelliarmus:'除你武器（缴械咒）',lumos:'荧光闪烁（照明咒）',accio:'飞来咒',alohomora:'阿拉霍洞开（开锁咒）'
}));
export function bookGloss(key,capital){
 const singular=key==='horcruxes'?'horcrux':key==='witches'?'witch':key.replace(/s$/,'');
 const name=capital&&(named.get(key)||named.get(key.replaceAll('-','')));
 if(name)return name;
 if(capital&&['gryffindor','slytherin','hufflepuff','ravenclaw'].includes(singular))return named.get(singular)+'的学生';
 return magical.get(key)||magical.get(singular)
}

export const contractions=new Map(Object.entries({
 "i'm":"I am · 我是，我正在","you're":"you are · 你是，你们是","we're":"we are · 我们是，我们正在",
 "they're":"they are · 他们是，他们正在","it's":"it is / it has · 它是，或它已经",
 "he's":"he is / he has · 他是，或他已经","she's":"she is / she has · 她是，或她已经",
 "that's":"that is / that has · 那是，或那已经","there's":"there is / there has · 有，存在",
 "here's":"here is · 这就是，给你","what's":"what is / what has · 是什么，或发生了什么",
 "who's":"who is / who has · 谁是，或谁已经","where's":"where is / where has · 在哪里，去了哪里",
 "how's":"how is / how has · 怎么样","let's":"let us · 我们一起……吧","d'you":"do you · 你……吗",
 "don't":"do not · 不，别","doesn't":"does not · 不","didn't":"did not · 没有，没做",
 "aren't":"are not · 不是，没有","isn't":"is not · 不是，没有","wasn't":"was not · 当时不是，当时没有",
 "weren't":"were not · 当时不是，当时没有","haven't":"have not · 还没有","hasn't":"has not · 还没有",
 "hadn't":"had not · 当时还没有","can't":"cannot · 不能，不可能","couldn't":"could not · 不能，没能",
 "won't":"will not · 不会，不愿","wouldn't":"would not · 不会，不愿","shouldn't":"should not · 不应该",
 "shan't":"shall not · 将不会","mustn't":"must not · 禁止，不许","needn't":"need not · 不必",
 "mightn't":"might not · 可能不","ain't":"am not / is not / are not / have not / has not · 口语中的否定形式",
 "must've":"must have · 一定已经……了","could've":"could have · 本来可以，或可能已经",
 "would've":"would have · 本来会……","should've":"should have · 本应该……","might've":"might have · 可能已经",
 "who'd":"who would / who had · 谁会，或谁已经","what're":"what are · 是什么，在做什么",
 "g'night":"good night · 晚安","c'mon":"come on · 来吧，快点儿","y'know":"you know · 你知道的",
 "s'pose":"suppose · 认为，假设","that'll":"that will · 那会……","how're":"how are · 怎么样",
 "yeh'll":"you will · 你将会，口语写法","who'll":"who will · 谁会","there'll":"there will · 将会有"
}));
for(const [pronoun,zh] of Object.entries({I:'我',you:'你（们）',we:'我们',they:'他们',he:'他',she:'她',it:'它'})){
 contractions.set(pronoun.toLowerCase()+"'d",pronoun+' would / '+pronoun+' had · '+zh+'会，或'+zh+'当时已经');
 contractions.set(pronoun.toLowerCase()+"'ll",pronoun+' will · '+zh+'将会');
 if(!['he','she','it'].includes(pronoun))contractions.set(pronoun.toLowerCase()+"'ve",pronoun+' have · '+zh+'已经')
}
