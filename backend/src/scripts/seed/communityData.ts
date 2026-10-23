export interface SeedReview {
  placeName: string;
  userEmail: string;
  rating: number;
  comment: string;
  status: "APPROVED" | "PENDING" | "REJECTED";
  helpful: number;
}

export interface SeedPost {
  userEmail: string;
  title: string;
  content: string;
  city: string;
  days: number;
  budgetVnd: number;
  tags: string[];
  images?: string[];
  featured: boolean;
  likes: number;
  comments: { userEmail: string; content: string }[];
}

export const SEED_POSTS: SeedPost[] = [
  {
    userEmail: "lan.nguyen@travel.ai",
    title: "Kinh nghiệm du lịch Đà Lạt 3 ngày 2 đêm tự túc chỉ 2.3 triệu/người",
    content: `Chào mọi người! Mình vừa có chuyến đi Đà Lạt 3N2Đ siêu đáng nhớ cùng bạn thân với tiêu chí: ngắm cảnh đẹp, ăn ngon đúng vị bản địa và chi phí cực kỳ hợp lý.

Dưới đây là một số mẹo mình đúc kết được:
1. Phương tiện: Bọn mình đi xe giường nằm khứ hồi (khoảng 600k/người) và thuê xe máy tại homestay (120k/ngày, xăng tự đổ). Đi xe máy ở Đà Lạt cảm giác lên dốc đèo mát lạnh rất đã!
2. Chỗ ở: Chọn homestay gỗ khu Khe Sanh hoặc Trại Mát, vừa rẻ lại vừa có view thung lũng ngắm bình minh sương sớm cực chill.
3. Ẩm thực: Đừng bỏ qua lẩu gà lá é Tao Ngộ ở đường 3/4 (nhớ đến trước 18h để khỏi xếp hàng), lẩu bò Ba Toa quán Gỗ nguyên bản trong hẻm Hoàng Diệu, và bánh mì xíu mại Ri 79 ăn sáng.
4. Săn mây: Nên dậy từ 4h30 sáng lên Đồi Đa Phú hoặc Cầu Đất, kiểm tra dự báo độ ẩm > 85% và gió nhẹ thì xác suất săn được biển mây bồng bềnh là 90% nha!`,
    city: "Đà Lạt",
    days: 3,
    budgetVnd: 2300000,
    tags: ["đà lạt", "săn mây", "tiết kiệm", "ẩm thực", "check-in"],
    images: [
      "https://images.unsplash.com/photo-1570789210967-2cac24afeb00?w=1200&q=80",
      "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&q=80",
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80"
    ],
    featured: true,
    likes: 64,
    comments: [
      {
        userEmail: "demo@travel.ai",
        content: "Bài viết chi tiết quá bạn ơi! Cho mình hỏi quán lẩu bò Ba Toa buổi trưa có đông không ạ?",
      },
      {
        userEmail: "lan.nguyen@travel.ai",
        content: "Buổi trưa quán Gỗ khá đông khách địa phương và du khách, bạn nên ghé tầm 11h15 hoặc sau 13h là thoải mái nhất nhé!",
      },
      {
        userEmail: "thao.vy@travel.ai",
        content: "Chuẩn luôn! Lẩu gà lá é ăn vào tối se se lạnh ở Đà Lạt là số 1 luôn ấy.",
      },
      {
        userEmail: "hoang.nam@travel.ai",
        content: "Cảm ơn Lan nhé, lịch trình rất vừa vặn, không bị chạy đua điểm đến.",
      },
    ],
  },
  {
    userEmail: "minh.tran@travel.ai",
    title: "Đà Nẵng - Hội An: Lịch trình 3N2Đ chụp ảnh 'cháy máy' cho cặp đôi",
    content: `Chuyến đi vừa rồi mình dẫn bạn gái đi Đà Nẵng - Hội An kỷ niệm 2 năm yêu nhau. Mục tiêu chính là vừa nghỉ dưỡng biển, vừa chụp được nhiều ảnh đẹp mà không bị mệt.

Lịch trình tóm tắt:
- Ngày 1: Đến Đà Nẵng, tắm biển Mỹ Khê buổi chiều, hoàng hôn lên Bán đảo Sơn Trà ngắm trọn thành phố từ Chùa Linh Ứng. Tối ghé ăn hải sản Năm Đảnh tươi ngon rẻ bất ngờ rồi ngắm cầu Rồng phun lửa lúc 21h.
- Ngày 2: Thuê xe máy chạy vào Hội An. Trưa ghé ăn cơm gà Bà Buội, chiều uống trà thảo mộc Nước Mót, tối đi thuyền thả hoa đăng trên sông Hoài. Hội An về đêm dưới ánh đèn lồng lãng mạn vô cùng!
- Ngày 3: Sáng sớm chụp ảnh tại Chùa Cầu và góc phố hoa giấy Hoàng Văn Thụ vắng người, sau đó ghé Bà Nà Hills check-in Cầu Vàng lúc sương mù giăng lối.

Tips sống ảo: Ở Hội An các bạn nên mặc đồ tone màu trắng, be hoặc vàng mù tạt để nổi bật trên nền tường vàng cổ kính nhé!`,
    city: "Đà Nẵng",
    days: 3,
    budgetVnd: 3500000,
    tags: ["đà nẵng", "hội an", "couple", "nhiếp ảnh", "biển mỹ khê"],
    images: [
      "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?w=1200&q=80",
      "https://images.unsplash.com/photo-1583417319070-4a69db38a482?w=1200&q=80",
      "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=1200&q=80"
    ],
    featured: true,
    likes: 82,
    comments: [
      {
        userEmail: "lan.nguyen@travel.ai",
        content: "Góc ảnh Hội An của anh Minh đẹp xuất sắc luôn! Màu ảnh phim rất hợp phố cổ.",
      },
      {
        userEmail: "demo@travel.ai",
        content: "Thả hoa đăng trên sông Hoài giá khoảng bao nhiêu vậy bạn ơi?",
      },
      {
        userEmail: "minh.tran@travel.ai",
        content: "Giá thuyền niêm yết theo quy định: 150k cho thuyền 1-3 người trong 20 phút, đèn hoa đăng mua thêm 10k/chiếc nhé bạn!",
      },
    ],
  },
  {
    userEmail: "hoang.nam@travel.ai",
    title: "Khám phá nét cổ kính xứ Huế 2 ngày 1 đêm: Hành trình về miền Di sản",
    content: `Huế không hề buồn như nhiều người nghĩ, mà Huế mang một chiều sâu lịch sử và văn hóa khiến ai yêu kiến trúc cổ xưa đều phải say đắm.

Gợi ý hành trình 2 ngày đậm chất di sản:
- Ngày 1: Dành trọn buổi sáng khám phá Đại Nội Huế. Nhớ thuê hướng dẫn viên hoặc dùng audio guide tại Ngọ Môn để hiểu hết các điển tích cung đình triều Nguyễn. Chiều đi thuyền ngắm hoàng hôn Chùa Thiên Mụ bên sông Hương. Tối thưởng thức ca Huế trên thuyền rồng.
- Ngày 2: Đi thăm hai lăng tẩm đặc sắc nhất là Lăng Khải Định (kiệt tác khảm sành sứ Á - Âu) và Lăng Tự Đức (hài hòa với thiên nhiên thơ mộng). Trưa ghé quán Bà Đỏ ăn bánh bèo, bánh nậm, bánh lọc gia truyền.

Lưu ý: Đại Nội rất rộng và ít bóng râm ở sân triều nghi, mọi người nhớ mang theo nón lá hoặc ô và nước uống nhé!`,
    city: "Huế",
    days: 2,
    budgetVnd: 1800000,
    tags: ["huế", "đại nội", "lăng tẩm", "văn hóa", "di sản unesco"],
    images: [
      "https://images.unsplash.com/photo-1569154941061-e231b4725ef1?w=1200&q=80",
      "https://images.unsplash.com/photo-1584551246679-0daf3d275d0f?w=1200&q=80"
    ],
    featured: false,
    likes: 45,
    comments: [
      {
        userEmail: "thao.vy@travel.ai",
        content: "Bánh bèo chén ở quán Bà Đỏ tôm cháy thơm phức giòn rụm, ăn 2 khay mới đã thèm!",
      },
      {
        userEmail: "lan.nguyen@travel.ai",
        content: "Lăng Khải Định nhìn ngoài đời choáng ngợp thật sự, kỹ thuật ghép sành sứ đỉnh cao.",
      },
    ],
  },
  {
    userEmail: "thao.vy@travel.ai",
    title: "Food tour Hà Nội 24 giờ: Ăn sập 36 phố phường với 500k",
    content: `Chào các tín đồ ẩm thực! Hôm nay Vy xin chia sẻ cẩm nang ăn uống một ngày trọn vẹn tại phố cổ Hà Nội, vừa ngon, vừa chuẩn phong vị thủ đô:

- 07:00: Phở Bát Đàn (60k) - bát phở bò tái nạm nước dùng trong vắt ngọt xương, hành hoa thơm phức.
- 08:30: Cà phê trứng Giảng (40k) - lớp kem trứng béo ngậy ngọt nhẹ, uống lúc còn nóng hổi ngắm phố Nguyễn Hữu Huân.
- 12:00: Bún chả Hương Liên (75k) - thịt nướng than hoa thơm lừng chấm nước mắm giấm ớt đu đủ giòn sần sật.
- 15:30: Kem Tràng Tiền (15k) - que kem cốm dẻo thơm đi dạo quanh hồ Gươm.
- 18:30: Bánh cuốn Gia An hoặc nem chua rán ngõ Tạm Thương (80k).
- 21:00: Làm cốc bia hơi Tạ Hiện mát lạnh (50k) ngắm phố phường nhộn nhịp về đêm.

Tổng chi phí ăn uống chỉ khoảng 350k - 400k/người mà no nê căng bụng từ sáng đến đêm!`,
    city: "Hà Nội",
    days: 1,
    budgetVnd: 500000,
    tags: ["hà nội", "food tour", "phở bát đàn", "cà phê trứng", "ẩm thực"],
    images: [
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&q=80",
      "https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?w=1200&q=80",
      "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&q=80"
    ],
    featured: false,
    likes: 56,
    comments: [
      {
        userEmail: "demo@travel.ai",
        content: "Lưu lại ngay để cuối tuần này bay ra Hà Nội thử liền! Cảm ơn review có tâm của Vy.",
      },
      {
        userEmail: "minh.tran@travel.ai",
        content: "Cà phê trứng Giảng vẫn là huyền thoại, không đâu làm được lớp bọt mịn ngậy mà không tanh như ở đây.",
      },
    ],
  },
  {
    userEmail: "lan.nguyen@travel.ai",
    title: "Nha Trang mùa biển đẹp nhất: Lặn ngắm san hô Hòn Mun & Food tour hải sản",
    content: `Thời điểm lý tưởng nhất để đến Nha Trang là từ tháng 3 đến tháng 9, trời trong xanh biếc, biển êm và nắng vàng rực rỡ.

Trải nghiệm tuyệt vời nhất với mình là tour lặn biển ở Hòn Mun. Nước biển trong vắt nhìn thấy cả đáy, những rạn san hô đủ sắc màu cùng đàn cá bơi lội ngay quanh người cảm giác như đang lạc vào phim trường thủy cung vậy.

Tối đến nhất định phải ghé đường tháp Bà ăn bánh căn hải sản mực trứng ngập mặt và ăn tô bún cá sứa Năm Beo thanh mát giải nhiệt.`,
    city: "Nha Trang",
    days: 3,
    budgetVnd: 3200000,
    tags: ["nha trang", "hòn mun", "lặn biển", "hải sản", "biển đảo"],
    images: [
      "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&q=80",
      "https://images.unsplash.com/photo-1544551763-46a013bb70d5?w=1200&q=80"
    ],
    featured: false,
    likes: 39,
    comments: [
      {
        userEmail: "hoang.nam@travel.ai",
        content: "Bún sứa Nha Trang ăn sáng thanh nhẹ rất hợp thời tiết biển, sứa giòn dai sần sật.",
      },
    ],
  },
  {
    userEmail: "minh.tran@travel.ai",
    title: "Một chiều ngắm hoàng hôn Sài Gòn từ Saigon Waterbus",
    content: `Nếu bạn muốn tìm một góc nhìn thật khác về Sài Gòn phồn hoa mà không phải chen chúc khói bụi kẹt xe, hãy mua một vé buýt sông (Waterbus) chỉ với 15.000đ/lượt.

Khoảng 16h45 đón tàu từ bến Bạch Đằng đi bến Bình An hoặc Linh Đông. Tàu lướt êm ru trên sông Sài Gòn, gió thổi lồng lộng mát rượi. Khi hoàng hôn buông xuống, tòa tháp Landmark 81 và Bitexco bắt đầu lên đèn lung linh phản chiếu trên mặt nước, đẹp ngỡ ngàng như tranh vẽ!`,
    city: "TP. Hồ Chí Minh",
    days: 1,
    budgetVnd: 100000,
    tags: ["sài gòn", "waterbus", "hoàng hôn", "landmark 81", "bến bạch đằng"],
    images: [
      "https://images.unsplash.com/photo-1583417658709-322197e97495?w=1200&q=80",
      "https://images.unsplash.com/photo-1508804185872-d7badad00f7d?w=1200&q=80"
    ],
    featured: false,
    likes: 51,
    comments: [
      {
        userEmail: "lan.nguyen@travel.ai",
        content: "Đi waterbus chiều mát cực kỳ luôn, mang máy ảnh chụp ngược sáng tòa nhà cực nghệ!",
      },
      {
        userEmail: "thao.vy@travel.ai",
        content: "Đến bến Bình An có quán cà phê ven sông ngồi ngắm trọn vẹn Landmark 81 lên đèn nữa nè mọi người ơi.",
      },
    ],
  },
];

export const SEED_REVIEWS: SeedReview[] = [
  // Đà Lạt
  {
    placeName: "Quảng trường Lâm Viên",
    userEmail: "lan.nguyen@travel.ai",
    rating: 5,
    comment: "Không gian thoáng đãng ngay trung tâm, nhìn ra hồ Xuân Hương rất mát mẻ. Buổi chiều tối có nhiều hoạt động trượt ván, thả diều và ăn vặt bánh tráng nướng, sữa đậu nành rất vui.",
    status: "APPROVED",
    helpful: 12,
  },
  {
    placeName: "Lẩu Gà Lá É Tao Ngộ",
    userEmail: "thao.vy@travel.ai",
    rating: 5,
    comment: "Hương vị lẩu gà lá é ở đây vẫn là chuẩn nhất Đà Lạt. Nước dùng nấu ngọt xương thanh, thịt gà ta đồi chắc nịch không bị bở. Điểm trừ là quán luôn đông, nên đi sớm trước 18h để có bàn nhanh.",
    status: "APPROVED",
    helpful: 18,
  },
  {
    placeName: "Tiệm Cà Phê Túi Mơ To",
    userEmail: "minh.tran@travel.ai",
    rating: 5,
    comment: "Vườn cúc họa mi nở rộ trắng muốt chụp ảnh siêu thơ. Buổi chiều ngồi ngắm hoàng hôn buông dần xuống thung lũng nhà lồng đèn vàng rực rỡ cảm giác rất bình yên.",
    status: "APPROVED",
    helpful: 15,
  },
  {
    placeName: "Ga Đà Lạt",
    userEmail: "hoang.nam@travel.ai",
    rating: 4,
    comment: "Kiến trúc Pháp cổ kính nguyên vẹn với 3 mái chóp đặc trưng. Điểm chụp hình đẹp hoài niệm, vé tham quan 50k rất hợp lý. Nếu có thời gian nên mua vé tàu cổ trải nghiệm đi Trại Mát.",
    status: "APPROVED",
    helpful: 8,
  },
  {
    placeName: "Trượt Máng Alpine Coaster Thác Datanla",
    userEmail: "demo@travel.ai",
    rating: 5,
    comment: "Trải nghiệm cực kỳ phấn khích! Máng trượt có phanh tự điều chỉnh tốc độ, lượn qua các khúc cua giữa rừng thông thông gió mát rượi. Rất an toàn và đáng từng đồng.",
    status: "APPROVED",
    helpful: 21,
  },

  // Đà Nẵng
  {
    placeName: "Cầu Rồng Đà Nẵng",
    userEmail: "minh.tran@travel.ai",
    rating: 5,
    comment: "Biểu tượng tuyệt đẹp của thành phố! Tối thứ 7 và Chủ Nhật cầu phun lửa và nước lúc 21h thu hút rất đông du khách. Mẹo nhỏ: đứng ở phía đuôi rồng hoặc bờ cầu Trần Thị Lý để tránh bị ướt khi phun nước.",
    status: "APPROVED",
    helpful: 25,
  },
  {
    placeName: "Bãi Biển Mỹ Khê",
    userEmail: "lan.nguyen@travel.ai",
    rating: 5,
    comment: "Bãi cát trắng mịn màng thoai thoải, nước biển trong vắt không có sỏi đá. Dịch vụ tắm tráng nước ngọt và cứu hộ bãi biển làm rất chuyên nghiệp, an toàn.",
    status: "APPROVED",
    helpful: 14,
  },
  {
    placeName: "Hải Sản Năm Đảnh",
    userEmail: "thao.vy@travel.ai",
    rating: 5,
    comment: "Quán nằm trong hẻm sâu ngoằn ngoèo nhưng đồ ăn thì ngon đỉnh chóp! Ốc hương sốt bơ tỏi ăn kèm bánh mì chấm sốt béo ngậy, ghẹ hấp tươi ngọt thịt. Giá cả rất phải chăng.",
    status: "APPROVED",
    helpful: 30,
  },
  {
    placeName: "Khu Du Lịch Sun World Ba Na Hills",
    userEmail: "hoang.nam@travel.ai",
    rating: 5,
    comment: "Cầu Vàng nhìn tận mắt thực sự hùng vĩ giữa mây trời. Không khí se lạnh như châu Âu, các show diễn nghệ thuật của vũ công quốc tế được đầu tư rất bài bản.",
    status: "APPROVED",
    helpful: 22,
  },

  // Hội An
  {
    placeName: "Phố Cổ Hội An",
    userEmail: "lan.nguyen@travel.ai",
    rating: 5,
    comment: "Một không gian di sản đầy chất thơ. Buổi sáng sớm khoảng 6h-7h phố cổ rất vắng vẻ thanh bình, thích hợp tản bộ chụp ảnh. Tối đến hàng ngàn lồng đèn sáng rực rỡ soi bóng sông Hoài.",
    status: "APPROVED",
    helpful: 27,
  },
  {
    placeName: "Cơm Gà Bà Buội",
    userEmail: "thao.vy@travel.ai",
    rating: 4,
    comment: "Cơm gà hạt vàng óng ánh thơm mùi mỡ gà, thịt gà ta xé bóp hành tây rau răm đậm đà. Nước mắm gừng ớt chấm kèm pha rất vừa miệng, đĩa dưa chua ăn kèm giúp chống ngấy tốt.",
    status: "APPROVED",
    helpful: 16,
  },
  {
    placeName: "Bánh Mì Phượng Hội An",
    userEmail: "demo@travel.ai",
    rating: 5,
    comment: "Bánh mì giòn rụm, vỏ mỏng ruột mềm ngập tràn pate, thịt nướng, chả lụa và nước sốt bí truyền đặc quánh thơm lừng. Rất xứng đáng với danh tiếng quốc tế!",
    status: "APPROVED",
    helpful: 19,
  },
  {
    placeName: "Thuyền Thả Hoa Đăng Sông Hoài",
    userEmail: "minh.tran@travel.ai",
    rating: 5,
    comment: "Ngồi thuyền gỗ bồng bềnh lúc hoàng hôn buông xuống, nghe cô lái đò kể chuyện phố Hội xưa và tự tay thả chiếc hoa đăng giấy trôi lững lờ trên sông là kỷ niệm khó quên.",
    status: "APPROVED",
    helpful: 20,
  },

  // Huế
  {
    placeName: "Đại Nội Kinh Thành Huế",
    userEmail: "hoang.nam@travel.ai",
    rating: 5,
    comment: "Quy mô rộng lớn, kiến trúc Ngọ Môn và Điện Thái Hòa được phục dựng rất tráng lệ. Nên dành tối thiểu 2-3 tiếng để tham quan hết các cung điện và chụp ảnh áo dài cổ phục.",
    status: "APPROVED",
    helpful: 18,
  },
  {
    placeName: "Bún Bò Huế Mụ Rơi",
    userEmail: "thao.vy@travel.ai",
    rating: 5,
    comment: "Tô bún bò chuẩn gốc Huế: nước dùng trong nhưng thơm nồng mắm ruốc và sả tươi, giò heo ninh nhừ vừa tới, chả cua giòn ngọt bùi. Giá chỉ 50k mà chất lượng tuyệt hảo.",
    status: "APPROVED",
    helpful: 24,
  },
  {
    placeName: "Lăng Vua Khải Định (Ứng Lăng)",
    userEmail: "lan.nguyen@travel.ai",
    rating: 5,
    comment: "Nghệ thuật khảm sành sứ và thủy tinh ở Cung Thiên Định tinh xảo đến từng chi tiết nhỏ. Bức họa 'Cửu Long Ẩn Vân' trên trần điện vẽ bằng chân của nghệ nhân Phan Văn Tánh quá ngoạn mục.",
    status: "APPROVED",
    helpful: 17,
  },

  // Hà Nội
  {
    placeName: "Hồ Hoàn Kiếm & Đền Ngọc Sơn",
    userEmail: "lan.nguyen@travel.ai",
    rating: 5,
    comment: "Cầu Thê Húc màu đỏ son uốn cong dẫn vào đền Ngọc Sơn giữa mặt hồ trong xanh biếc. Buổi chiều đi dạo quanh hồ hít thở không khí mùa thu Hà Nội thì không gì tuyệt vời bằng.",
    status: "APPROVED",
    helpful: 19,
  },
  {
    placeName: "Cà Phê Giảng (Cà Phê Trứng)",
    userEmail: "thao.vy@travel.ai",
    rating: 5,
    comment: "Cà phê trứng ở Giảng là chuẩn nhất! Lớp kem trứng đánh mịn màng béo ngậy ngọt dịu, hòa cùng cà phê đậm đà nóng hổi bên dưới, hoàn toàn không hề có mùi tanh của trứng.",
    status: "APPROVED",
    helpful: 26,
  },
  {
    placeName: "Phở Gia Truyền Bát Đàn",
    userEmail: "minh.tran@travel.ai",
    rating: 5,
    comment: "Xếp hàng tự bưng tô phở nóng hổi nghi ngút khói là nét văn hóa đặc trưng thú vị. Nước dùng ngọt thanh từ tủy bò không lạm dụng mì chính, bò tái lăn mềm ngậy ăn cùng quẩy giòn tan.",
    status: "APPROVED",
    helpful: 21,
  },

  // Reviews PENDING (phục vụ kiểm thử hàng đợi duyệt Admin)
  {
    placeName: "Khách Sạn Colline Đà Lạt",
    userEmail: "demo@travel.ai",
    rating: 5,
    comment: "Khách sạn nằm ngay trung tâm rất tiện đi lại chợ đêm. Phòng ốc sạch sẽ, cách âm tốt và buffet sáng phong phú. Nhân viên lễ tân hỗ trợ nhiệt tình.",
    status: "PENDING",
    helpful: 0,
  },
  {
    placeName: "Săn Mây Đồi Đa Phú & Cắm Trại",
    userEmail: "demo@travel.ai",
    rating: 4,
    comment: "Cảnh biển mây lúc 5h30 sáng đẹp mê hồn không từ ngữ nào tả xiết. Đường lên hơi dốc và sỏi trơn, bạn nào tay lái yếu nên đi bộ từ chân đồi lên cho an toàn.",
    status: "PENDING",
    helpful: 0,
  },
  {
    placeName: "Bánh Tráng Cuốn Thịt Heo Quán Trần",
    userEmail: "demo@travel.ai",
    rating: 5,
    comment: "Thịt heo hai đầu da luộc cắt đều tay rất khéo, đĩa rau rừng tươi rói hơn chục loại rau khác nhau. Chén mắm nêm pha thơm nồng đậm đà đúng chất miền Trung.",
    status: "PENDING",
    helpful: 0,
  },
];
