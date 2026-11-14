import { SeedPlaceItem } from "./placesData";

export const NEW_CITIES_PLACES: SeedPlaceItem[] = [
  // ==========================================
  // PHÚ QUỐC (ĐẢO NGỌC)
  // ==========================================
  // ATTRACTION
  {
    name: "VinWonders Phú Quốc",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Bãi Dài, Gành Dầu, TP. Phú Quốc, Kiên Giang",
    latitude: 10.3328,
    longitude: 103.8569,
    priceLevel: 4,
    avgPriceVnd: 950000,
    description: "Công viên chủ đề lớn nhất Việt Nam quy mô hàng đầu châu Á với 6 phân khu kỳ quan thế giới, công viên nước khổng lồ và Thủy Cung Cung Điện Hải Vương hình rùa biển huyền thoại.",
    images: [
      { url: "https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?w=1200&auto=format&fit=crop&q=80", caption: "Cung điện Hải Vương hình rùa khổng lồ tại VinWonders Phú Quốc" },
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Không gian lâu đài kỳ quan tráng lệ rực rỡ sắc màu" }
    ],
    openingHours: "09:00 - 19:30",
    tags: ["vinwonders", "công viên chủ đề", "thủy cung", "bãi dài", "vui chơi giải trí"],
    rating: 4.8,
    avgDuration: 240,
    features: { themePark: true, aquarium: true, waterPark: true, restaurantsOnSite: true, lockerService: true }
  },
  {
    name: "Grand World Phú Quốc (Thành Phố Không Ngủ)",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Khu Bãi Dài, Xã Gành Dầu, TP. Phú Quốc, Kiên Giang",
    latitude: 10.3230,
    longitude: 103.8610,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Tổ hợp giải trí không ngủ 24/7 với kênh đào Venice lãng mạn, công trình tre Huyền Thoại Tre lớn nhất Việt Nam và bảo tàng Gấu Teddy Bear sinh động.",
    images: [
      { url: "https://images.unsplash.com/photo-1523906834658-6e2522d4282d?w=1200&auto=format&fit=crop&q=80", caption: "Kênh đào phong cách Venice thơ mộng tại Grand World Phú Quốc" }
    ],
    openingHours: "Mở cả ngày (24/7)",
    tags: ["grand world", "thành phố không ngủ", "kênh đào venice", "check-in", "miễn phí"],
    rating: 4.7,
    avgDuration: 180,
    features: { open24h: true, riverGondola: true, nightLighting: true, freeEntrance: true }
  },
  {
    name: "Bãi Sao Phú Quốc",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Bãi Sao, Phường An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0520,
    longitude: 104.0320,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bãi biển đẹp bậc nhất đảo Phú Quốc với bãi cát trắng mịn như kem trải dài hình cánh cung ôm trọn làn nước trong vắt phẳng lặng màu xanh ngọc bích.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bãi cát trắng mịn và làn nước trong xanh ngọc bích tại Bãi Sao" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi sao", "biển đẹp", "cát trắng", "an thới", "tắm biển"],
    rating: 4.7,
    avgDuration: 120,
    features: { beachAccess: true, waterSports: true, deckChairs: true, restaurantsNearby: true }
  },
  {
    name: "Dinh Cậu & Mũi Dinh Cậu",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Khu phố 2, Phường Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2185,
    longitude: 103.9575,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Biểu tượng tâm linh thiêng liêng tọa lạc trên ghềnh đá hướng biển nơi ngư dân gửi gắm niềm tin trước mỗi chuyến vươn khơi, điểm ngắm hoàng hôn đỏ rực tuyệt đẹp.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Dinh Cậu cổ kính đón trọn ánh hoàng hôn buông xuống biển Tây" }
    ],
    openingHours: "07:00 - 20:30",
    tags: ["dinh cậu", "tâm linh", "ngắm hoàng hôn", "dương đông", "ghềnh đá"],
    rating: 4.6,
    avgDuration: 45,
    features: { freeEntrance: true, sunsetView: true, historicTemple: true }
  },
  {
    name: "Làng Chài Rạch Vẹm (Vương Quốc Sao Biển)",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Rạch Vẹm, Xã Gành Dầu, TP. Phú Quốc, Kiên Giang",
    latitude: 10.3582,
    longitude: 103.9215,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Vương quốc sao biển nguyên sơ với những cây cầu gỗ mộc mạc vươn dài ra biển, nhà bè hải sản dân dã và đàn sao biển đỏ rực dưới làn nước biển trong suốt.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Những chiếc cầu gỗ mộc mạc vươn ra biển tại làng chài Rạch Vẹm" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["sao biển", "rạch vẹm", "làng chài", "hoang sơ", "chụp ảnh"],
    rating: 4.6,
    avgDuration: 90,
    features: { rusticSeafood: true, starFishArea: true, woodenBridges: true }
  },
  {
    name: "Di Tích Lịch Sử Nhà Tù Phú Quốc",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "350 Nguyễn Văn Cừ, An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0460,
    longitude: 104.0195,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Di tích lịch sử cấp quốc gia đặc biệt tái hiện chân thực tinh thần kiên trung bất khuất của hàng vạn chiến sĩ cách mạng qua các mô hình phục dựng chuồng cọp kẽm gai.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Khu di tích lịch sử nhà tù Phú Quốc ghi dấu thời kỳ chiến tranh gian khổ" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["lịch sử", "nhà tù phú quốc", "di tích", "tri ân", "an thới"],
    rating: 4.7,
    avgDuration: 75,
    features: { historicalMemorial: true, guidedTour: true, freeEntrance: true }
  },
  {
    name: "Khu Du Lịch Sinh Thái Suối Tranh",
    category: "ATTRACTION",
    city: "Phú Quốc",
    address: "Tỉnh lộ 47, Ấp Suối Mây, Dương Tơ, TP. Phú Quốc, Kiên Giang",
    latitude: 10.1770,
    longitude: 103.9980,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Dòng suối tự nhiên uốn lượn qua các khe đá rợp bóng rừng nguyên sinh với thác nước trắng xóa mát lạnh, điểm dã ngoại tắm suối thư giãn tuyệt vời.",
    images: [
      { url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=1200&auto=format&fit=crop&q=80", caption: "Thác nước róc rách tươi mát giữa rừng nguyên sinh Suối Tranh" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["suối tranh", "thiên nhiên", "tắm suối", "dã ngoại", "rừng sinh thái"],
    rating: 4.5,
    avgDuration: 90,
    features: { trekkingPath: true, naturalStream: true, campingAllowed: true }
  },

  // RESTAURANT
  {
    name: "Bún Quậy Kiến Xây Bạch Đằng",
    category: "RESTAURANT",
    city: "Phú Quốc",
    address: "28 Bạch Đằng, Phường Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2178,
    longitude: 103.9602,
    priceLevel: 1,
    avgPriceVnd: 65000,
    description: "Quán bún quậy trứ danh nhất đảo ngọc với phong cách tự pha nước chấm độc đáo từ ớt, muối tiêu hạt tiêu và tắc, chả tôm mực tươi quết nóng bốc khói nghi ngút.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún quậy hải sản tươi rói nghi ngút khói thơm lừng" }
    ],
    openingHours: "07:00 - 22:30",
    tags: ["bún quậy", "kiến xây", "đặc sản phú quốc", "hải sản tươi", "dương đông"],
    rating: 4.6,
    avgDuration: 45,
    features: { authenticLocal: true, selfServiceSauce: true, airConditioning: true }
  },
  {
    name: "Nhà Hàng Hải Sản Ra Khơi",
    category: "RESTAURANT",
    city: "Phú Quốc",
    address: "131 Đường 30 Tháng 4, Phường Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2165,
    longitude: 103.9680,
    priceLevel: 2,
    avgPriceVnd: 280000,
    description: "Nhà hàng hải sản đông khách bậc nhất trung tâm Dương Đông với bể chứa hải sản bơi sống phong phú: ghẹ Hàm Ninh, tôm mũ ni nướng bơ tỏi và nhum biển nướng mỡ hành.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bàn tiệc hải sản biển Phú Quốc tươi ngon phong phú" }
    ],
    openingHours: "09:00 - 23:30",
    tags: ["hải sản ra khơi", "ghẹ hàm ninh", "nhum biển", "ẩm thực phú quốc"],
    rating: 4.6,
    avgDuration: 75,
    features: { liveSeafoodTanks: true, spaciousSeating: true, parking: true }
  },
  {
    name: "Chuồn Chuồn Bistro & Sky Bar",
    category: "RESTAURANT",
    city: "Phú Quốc",
    address: "Đồi Sao Mai, Trần Hưng Đạo, Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2120,
    longitude: 103.9650,
    priceLevel: 2,
    avgPriceVnd: 120000,
    description: "Tọa lạc trên đỉnh đồi Sao Mai với tầm nhìn panorama trọn vẹn vịnh Thái Lan và thị trấn Dương Đông, nơi thưởng thức cocktail nhiệt đới và ngắm hoàng hôn lãng mạn.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Không gian mở ngắm toàn cảnh biển hoàng hôn tại Chuồn Chuồn Bistro" }
    ],
    openingHours: "07:30 - 22:30",
    tags: ["chuồn chuồn bistro", "view hoàng hôn", "skybar", "cocktail", "đồi sao mai"],
    rating: 4.7,
    avgDuration: 60,
    features: { panoramicSunsetView: true, outdoorTerrace: true, liveAcoustic: true }
  },
  {
    name: "Quán Hải Sản Sông Xanh (Gỏi Cá Trích)",
    category: "RESTAURANT",
    city: "Phú Quốc",
    address: "Đường 30 Tháng 4, Khu phố 1, Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2150,
    longitude: 103.9695,
    priceLevel: 2,
    avgPriceVnd: 200000,
    description: "Nhà hàng ven sông Dương Đông mát rượi chuyên món gỏi cá trích cuốn bánh tráng kèm dừa nạo và nước mắm cá cơm 40 độ đạm đậm đà hương vị biển cả.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Món gỏi cá trích dừa nạo cuốn rau rừng đặc sản đảo Phú Quốc" }
    ],
    openingHours: "09:00 - 22:00",
    tags: ["gỏi cá trích", "sông xanh", "đặc sản đảo", "món ngon phú quốc"],
    rating: 4.6,
    avgDuration: 60,
    features: { riverView: true, localSpecialty: true }
  },

  // HOTEL
  {
    name: "Vinpearl Resort & Spa Phú Quốc",
    category: "HOTEL",
    city: "Phú Quốc",
    address: "Khu Bãi Dài, Xã Gành Dầu, TP. Phú Quốc, Kiên Giang",
    latitude: 10.3350,
    longitude: 103.8540,
    priceLevel: 4,
    avgPriceVnd: 3400000,
    description: "Khu nghỉ dưỡng 5 sao sang trọng bên bãi biển Bãi Dài với bể bơi ngoài trời rộng gần 5000m2, bãi biển riêng tư tuyệt đẹp và dịch vụ đưa đón sân bay chu đáo.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Bể bơi vô cực khổng lồ ôm trọn bờ biển Bãi Dài tại Vinpearl Resort" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["resort 5 sao", "vinpearl", "bãi dài", "hồ bơi lớn", "bãi biển riêng"],
    rating: 4.9,
    features: { privateBeach: true, massivePool: true, spa: true, shuttleBus: true, gym: true }
  },
  {
    name: "Salinda Resort Phu Quoc Island",
    category: "HOTEL",
    city: "Phú Quốc",
    address: "Đường Trần Hưng Đạo, Cửa Lấp, Dương Tơ, TP. Phú Quốc, Kiên Giang",
    latitude: 10.1870,
    longitude: 103.9660,
    priceLevel: 4,
    avgPriceVnd: 2900000,
    description: "Khu nghỉ dưỡng boutique 5 sao thanh lịch hòa mình giữa khu vườn nhiệt đới xanh mát và hồ bơi lọc muối điện phân thân thiện môi trường, view ngắm hoàng hôn đỉnh cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Không gian xanh yên tĩnh và đẳng cấp tại Salinda Resort" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["boutique resort", "5 sao", "hồ bơi muối", "dương tơ", "yên bình"],
    rating: 4.9,
    features: { saltWaterPool: true, luxurySpa: true, liveMusicDinner: true, beachfront: true }
  },
  {
    name: "Sunset Sanato Resort & Villas",
    category: "HOTEL",
    city: "Phú Quốc",
    address: "Bãi Trường, Dương Tơ, TP. Phú Quốc, Kiên Giang",
    latitude: 10.1620,
    longitude: 103.9720,
    priceLevel: 3,
    avgPriceVnd: 1950000,
    description: "Khu nghỉ dưỡng tọa lạc tại bãi biển ngắm hoàng hôn nổi tiếng bậc nhất Phú Quốc với các tác phẩm điêu khắc nghệ thuật đàn voi chân dài và cổng trời độc đáo.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Hoàng hôn kỳ ảo bên những biểu tượng nghệ thuật Sunset Sanato" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["sunset sanato", "resort bãi trường", "ngắm hoàng hôn", "villa biển"],
    rating: 4.7,
    features: { beachClub: true, artInstallations: true, beachfrontDining: true }
  },

  // ACTIVITY
  {
    name: "Cáp Treo Hòn Thơm Sun World",
    category: "ACTIVITY",
    city: "Phú Quốc",
    address: "Bãi Đất Đỏ, Phường An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0280,
    longitude: 104.0120,
    priceLevel: 3,
    avgPriceVnd: 650000,
    description: "Hành trình bay qua biển dài gần 8km trên tuyến cáp treo 3 dây vượt biển dài nhất thế giới, ngắm làng chài và cụm đảo An Thới trước khi thỏa thích vui chơi tại công viên nước Aquatopia.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Cáp treo vượt biển Hòn Thơm nhìn xuống các hòn đảo ngọc tuyệt đẹp" }
    ],
    openingHours: "08:30 - 17:30",
    tags: ["cáp treo hòn thơm", "sun world", "kỷ lục guinness", "công viên nước", "an thới"],
    rating: 4.9,
    avgDuration: 240,
    features: { cableCar: true, waterParkIncluded: true, islandTour: true }
  },
  {
    name: "Tour Cano 4 Đảo Lặn San Hô & Flycam",
    category: "ACTIVITY",
    city: "Phú Quốc",
    address: "Cảng Quốc Tế An Thới, Phường An Thới, TP. Phú Quốc, Kiên Giang",
    latitude: 10.0150,
    longitude: 104.0080,
    priceLevel: 3,
    avgPriceVnd: 850000,
    description: "Trải nghiệm cano cao tốc vi vu qua các hòn đảo đẹp nhất phía Nam: Hòn Móng Tay, Hòn Mây Rút, Hòn Gầm Ghì, lặn ngắm rạn san hô tự nhiên và chụp ảnh quay video flycam kỷ niệm.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Làn nước biển ngọc bích quanh Hòn Mây Rút trong tour cano 4 đảo" }
    ],
    openingHours: "08:00 - 16:30",
    tags: ["tour cano", "4 đảo", "lặn san hô", "flycam", "hòn mây rút"],
    rating: 4.8,
    avgDuration: 300,
    features: { speedBoat: true, snorkelingGear: true, flycamShooting: true, lunchIncluded: true }
  },
  {
    name: "Chợ Đêm Phú Quốc",
    category: "ACTIVITY",
    city: "Phú Quốc",
    address: "Đường Bạch Đằng & Nguyễn Trãi, Dương Đông, TP. Phú Quốc, Kiên Giang",
    latitude: 10.2175,
    longitude: 103.9610,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Trung tâm vui chơi ẩm thực đêm náo nhiệt nhất Phú Quốc với hàng trăm quầy hải sản tươi sống nướng mỡ hành, kem cuộn kem trái dừa, bánh khéo và kẹo đậu phộng Chou Chou.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Không khí nhộn nhịp sáng rực các quầy hải sản chợ đêm Phú Quốc" }
    ],
    openingHours: "17:30 - 23:30",
    tags: ["chợ đêm phú quốc", "ẩm thực đường phố", "hải sản đêm", "dương đông"],
    rating: 4.6,
    avgDuration: 90,
    features: { nightMarket: true, streetFood: true, souvenirs: true }
  },

  // ==========================================
  // SA PA (LÀO CAI)
  // ==========================================
  // ATTRACTION
  {
    name: "Bản Cát Cát",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Xã San Sả Hồ, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3275,
    longitude: 103.8340,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Ngôi làng cổ kính của đồng bào H'Mông nép mình dưới chân dãy Hoàng Liên Sơn với những chiếc cọn nước khổng lồ bằng tre, thác Tiên Sa bọt tung trắng xóa và cầu treo thơ mộng.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Dòng suối và cọn nước tre đặc trưng tại bản Cát Cát" }
    ],
    openingHours: "06:00 - 18:00",
    tags: ["bản cát cát", "h'mông", "ruộng bậc thang", "thác nước", "văn hóa tây bắc"],
    rating: 4.7,
    avgDuration: 150,
    features: { culturalPerformance: true, traditionalCostumes: true, scenicWalk: true }
  },
  {
    name: "Đèo Ô Quy Hồ & Cổng Trời Sa Pa",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Quốc lộ 4D, Đèo Ô Quy Hồ, Sa Pa, Lào Cai",
    latitude: 22.3550,
    longitude: 103.7750,
    priceLevel: 1,
    avgPriceVnd: 80000,
    description: "Một trong tứ đại đỉnh đèo hiểm trở bậc nhất Việt Nam nối liền hai tỉnh Lào Cai và Lai Châu, nơi du khách chiêm ngưỡng biển mây bồng bềnh và hoàng hôn tráng lệ nhất Tây Bắc.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Đường đèo uốn lượn hùng vĩ giữa biển mây Ô Quy Hồ" }
    ],
    openingHours: "06:30 - 18:30",
    tags: ["đèo ô quy hồ", "cổng trời", "tứ đại đỉnh đèo", "săn mây", "hoàng hôn"],
    rating: 4.8,
    avgDuration: 90,
    features: { cloudHunting: true, sunsetSpot: true, mountainView: true }
  },
  {
    name: "Khu Du Lịch Núi Hàm Rồng",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Trung tâm Thị xã Sa Pa, Lào Cai",
    latitude: 22.3330,
    longitude: 103.8450,
    priceLevel: 1,
    avgPriceVnd: 70000,
    description: "Ngọn núi hình đầu rồng uy nghiêm ngay sau lưng nhà thờ đá Sa Pa với vườn lan khoe sắc, vườn đá Thạch Lâm kỳ vĩ và Sân Mây ngắm toàn cảnh thung lũng Sa Pa từ trên cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=1200&auto=format&fit=crop&q=80", caption: "Vườn hoa rực rỡ sắc màu nhìn xuống toàn cảnh thị xã Sa Pa" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["núi hàm rồng", "vườn hoa lan", "sân mây", "view toàn cảnh", "trung tâm"],
    rating: 4.6,
    avgDuration: 120,
    features: { botanicalGarden: true, viewpoint: true, walkingTrail: true }
  },
  {
    name: "Nhà Thờ Đá Cổ Sa Pa",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Trung tâm Quảng trường Thị xã Sa Pa, Lào Cai",
    latitude: 22.3345,
    longitude: 103.8415,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Biểu tượng kiến trúc mang đậm dấu ấn Gothic La Mã do người Pháp xây dựng bằng đá đẽo từ năm 1895, tọa lạc uy nghiêm ở trung tâm quảng trường nơi diễn ra các lễ hội văn hóa.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Nhà thờ đá cổ Sa Pa bàng bạc trong màn sương mờ ảo" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["nhà thờ đá", "biểu tượng sa pa", "kiến trúc gothic", "quảng trường", "miễn phí"],
    rating: 4.7,
    avgDuration: 45,
    features: { freeEntrance: true, historicMonument: true, photoSpot: true }
  },
  {
    name: "Thung Lũng Mường Hoa & Bãi Đá Cổ",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Xã Hầu Thào, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3080,
    longitude: 103.8760,
    priceLevel: 1,
    avgPriceVnd: 80000,
    description: "Thung lũng ruộng bậc thang ngoạn mục nhất Sa Pa trải dài thoai thoải theo triền núi bên dòng suối Hoa róc rách cùng quần thể gần 200 phiến đá cổ khắc hình bí ẩn nghìn năm.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Ruộng bậc thang lượn sóng vàng óng ả tại thung lũng Mường Hoa" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["mường hoa", "ruộng bậc thang", "bãi đá cổ", "suối hoa", "di sản"],
    rating: 4.7,
    avgDuration: 120,
    features: { scenicValley: true, heritageSite: true, photoSpot: true }
  },
  {
    name: "Thác Bạc & Thác Tình Yêu Sa Pa",
    category: "ATTRACTION",
    city: "Sa Pa",
    address: "Quốc lộ 4D, Xã San Sả Hồ, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3610,
    longitude: 103.7780,
    priceLevel: 1,
    avgPriceVnd: 75000,
    description: "Dòng thác bạc đổ từ độ cao hơn 200m tung bọt trắng xóa như dải lụa mềm vắt ngang sườn núi Hoàng Liên Sơn, gắn liền với cung đường Suối Vàng thơ mộng của Thác Tình Yêu.",
    images: [
      { url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=1200&auto=format&fit=crop&q=80", caption: "Thác nước bạc tuôn trào cuồn cuộn giữa đại ngàn Tây Bắc" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["thác bạc", "thác tình yêu", "suối vàng", "thiên nhiên", "hùng vĩ"],
    rating: 4.6,
    avgDuration: 90,
    features: { naturalWaterfall: true, walkingBridges: true }
  },

  // RESTAURANT
  {
    name: "Quán Thắng Cố A Quỳnh Sa Pa",
    category: "RESTAURANT",
    city: "Sa Pa",
    address: "15 Thạch Sơn, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3360,
    longitude: 103.8430,
    priceLevel: 2,
    avgPriceVnd: 220000,
    description: "Quán ăn truyền thống Tây Bắc nổi danh với món thắng cố ngựa ninh nhừ cùng 12 vị thảo quả gia vị thơm nồng, lẩu gà đen hạt dổi và rượu ngô Bản Phố ấm nồng.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Nồi lẩu thắng cố nghi ngút khói thơm lừng gia vị vùng cao" }
    ],
    openingHours: "08:00 - 22:30",
    tags: ["thắng cố a quỳnh", "đặc sản tây bắc", "lẩu gà đen", "rượu ngô"],
    rating: 4.6,
    avgDuration: 75,
    features: { localHeritageFood: true, fireplace: true, liveEthnicMusic: true }
  },
  {
    name: "Nhà Hàng Đồi Cau (Lẩu Cá Hồi & Cá Tầm)",
    category: "RESTAURANT",
    city: "Sa Pa",
    address: "Ngõ 27 Fansipan, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3355,
    longitude: 103.8405,
    priceLevel: 2,
    avgPriceVnd: 280000,
    description: "Thưởng thức cá hồi vân và cá tầm Sa Pa nuôi suối lạnh tự nhiên: gỏi cá hồi cuốn lá cải ngồng chấm mù tạt, cá tầm nướng muối ớt và lẩu chua cay măng rừng thanh ngọt.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Mẹt cá hồi cá tầm Sa Pa tươi sống chế biến tinh tế" }
    ],
    openingHours: "09:00 - 22:00",
    tags: ["cá hồi sa pa", "cá tầm", "lẩu chua cay", "ẩm thực sapa"],
    rating: 4.7,
    avgDuration: 75,
    features: { liveColdwaterFish: true, scenicDining: true }
  },
  {
    name: "Viettrekking Coffee & Restaurant Sa Pa",
    category: "RESTAURANT",
    city: "Sa Pa",
    address: "33 Hoàng Liên, Sa Pa, Lào Cai",
    latitude: 22.3315,
    longitude: 103.8410,
    priceLevel: 1,
    avgPriceVnd: 85000,
    description: "Quán cafe nằm cuối dãy Hoàng Liên với ban công vô cực nhìn trọn đoàn tàu hoả leo núi Mường Hoa màu đỏ chạy giữa thung lũng mây trôi bồng bềnh.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Quán cafe ngắm trọn đoàn tàu Mường Hoa chạy xuyên thung lũng mây" }
    ],
    openingHours: "06:30 - 23:00",
    tags: ["viettrekking", "cafe săn mây", "tàu mường hoa", "view núi", "check-in"],
    rating: 4.8,
    avgDuration: 60,
    features: { cloudViewTerrace: true, scenicPhotography: true, hotDrinks: true }
  },
  {
    name: "Quán Nướng Ngói Sa Pa",
    category: "RESTAURANT",
    city: "Sa Pa",
    address: "Đường Điện Biên Phủ, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3370,
    longitude: 103.8445,
    priceLevel: 2,
    avgPriceVnd: 180000,
    description: "Thưởng thức các món nướng trên ngói than hồng trong tiết trời se lạnh: thịt lợn bản cắp nách tẩm mắc khén, bò cuộn nấm kim châm và cơm lam nướng giòn.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Đồ nướng than củi nóng hổi sưởi ấm đêm lạnh Sa Pa" }
    ],
    openingHours: "16:00 - 23:30",
    tags: ["đồ nướng sapa", "thịt lợn cắp nách", "cơm lam", "ấm cúng"],
    rating: 4.5,
    avgDuration: 60,
    features: { outdoorCharcoalBBQ: true, authenticLocal: true }
  },

  // HOTEL
  {
    name: "Hotel de la Coupole - MGallery Sapa",
    category: "HOTEL",
    city: "Sa Pa",
    address: "1 Hoàng Liên, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3338,
    longitude: 103.8410,
    priceLevel: 4,
    avgPriceVnd: 3800000,
    description: "Kiệt tác kiến trúc 5 sao do kiến trúc sư Bill Bensley thiết kế, kết hợp hoàn hảo giữa vẻ đẹp lộng lẫy thời kỳ Haute Couture Pháp thập niên 1920 và sắc màu thổ cẩm Tây Bắc.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc hoa lệ tựa lâu đài Pháp của Hotel de la Coupole" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["mgallery", "hotel de la coupole", "5 sao xa hoa", "kiến trúc pháp", "trung tâm"],
    rating: 4.9,
    features: { heatedIndoorPool: true, fineDining: true, rooftopBar: true, railwayStationDirect: true }
  },
  {
    name: "Silk Path Grand Sapa Resort & Spa",
    category: "HOTEL",
    city: "Sa Pa",
    address: "Đồi Quan 6, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3420,
    longitude: 103.8400,
    priceLevel: 4,
    avgPriceVnd: 2700000,
    description: "Khu nghỉ dưỡng 5 sao nằm biệt lập trên đồi Quan 6 như một lâu đài Pháp giữa trời mây, bao quanh bởi những vườn hoa hồng leo thơm ngát và view nhìn ra dãy Hoàng Liên Sơn.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Khu nghỉ dưỡng Silk Path Grand ẩn hiện giữa đồi hoa hồng và mây núi" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["silk path sapa", "resort 5 sao", "đồi hoa hồng", "view fansipan"],
    rating: 4.8,
    features: { fourSeasonPool: true, luxurySpa: true, panoramicMountainView: true }
  },
  {
    name: "Eco Palms House Sapa",
    category: "HOTEL",
    city: "Sa Pa",
    address: "Bản Lao Chải, Thị xã Sa Pa, Lào Cai",
    latitude: 22.3120,
    longitude: 103.8640,
    priceLevel: 3,
    avgPriceVnd: 1750000,
    description: "Khu bungalow sinh thái mộc mạc dựng bằng tre gỗ tự nhiên nép mình bên sườn đồi Bản Lao Chải, mở cửa sổ là thu trọn thảm lúa bậc thang Mường Hoa vào tầm mắt.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bungalow mộc mạc nhìn thẳng ra thung lũng ruộng bậc thang tuyệt mỹ" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["eco palms house", "retreat", "ruộng bậc thang", "bản lao chải", "yên bình"],
    rating: 4.8,
    features: { rusticEcoLodge: true, terraceValleyView: true, localCookingClass: true }
  },

  // ACTIVITY
  {
    name: "Chinh Phục Đỉnh Fansipan - Sun World Fansipan Legend",
    category: "ACTIVITY",
    city: "Sa Pa",
    address: "Tuyến cáp treo Fansipan, Sa Pa, Lào Cai",
    latitude: 22.3033,
    longitude: 103.7753,
    priceLevel: 3,
    avgPriceVnd: 850000,
    description: "Chạm tay vào cột mốc Nóc nhà Đông Dương cao 3.143m huyền thoại qua hệ thống cáp treo 3 dây hiện đại và chiêm bái quần thể tâm linh Phật giáo Đại tượng Phật A Di Đà bằng đồng.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Cột mốc đỉnh Fansipan 3.143m kiêu hãnh trên biển mây trắng" }
    ],
    openingHours: "07:30 - 17:30",
    tags: ["fansipan", "nóc nhà đông dương", "cáp treo", "đại tượng phật", "sun world"],
    rating: 4.9,
    avgDuration: 240,
    features: { recordCableCar: true, mountainRailway: true, spiritualComplex: true }
  },
  {
    name: "Trek Bản Tả Van & Tắm Lá Thuốc Dao Đỏ",
    category: "ACTIVITY",
    city: "Sa Pa",
    address: "Bản Tả Van & Xã Tả Phìn, Thị xã Sa Pa, Lào Cai",
    latitude: 22.2980,
    longitude: 103.8850,
    priceLevel: 2,
    avgPriceVnd: 200000,
    description: "Đi bộ dã ngoại men theo bờ suối qua bản làng thanh bình của người Giáy, sau đó ngâm mình trong bồn tắm gỗ pơ-mu với bài thuốc bí truyền từ hàng chục vị thảo dược của người Dao Đỏ.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Đường trekking uốn lượn bên bờ suối thanh bình tại bản Tả Van" }
    ],
    openingHours: "08:00 - 18:00",
    tags: ["trekking", "tả van", "tắm lá thuốc", "người dao đỏ", "thư giãn"],
    rating: 4.7,
    avgDuration: 180,
    features: { guidedTrekking: true, herbalBath: true, localCulture: true }
  },
  {
    name: "Chợ Đêm Sa Pa & Phố Nướng Cầu Mây",
    category: "ACTIVITY",
    city: "Sa Pa",
    address: "Đường Cầu Mây & Quảng trường trung tâm, Sa Pa, Lào Cai",
    latitude: 22.3340,
    longitude: 103.8435,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Dạo bước trên con phố cổ Cầu Mây lung linh ánh đèn vàng, thưởng thức bắp nướng, hạt dẻ nướng thơm bùi và hòa mình vào tiếng khèn tiếng sáo vùng cao nhộn nhịp.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Phố đêm Sa Pa rực rỡ sắc màu về đêm" }
    ],
    openingHours: "18:00 - 23:00",
    tags: ["chợ đêm sa pa", "phố cầu mây", "đồ nướng", "văn hóa bản địa"],
    rating: 4.6,
    avgDuration: 90,
    features: { nightMarket: true, streetFood: true, freeEntrance: true }
  },

  // ==========================================
  // NINH BÌNH
  // ==========================================
  // ATTRACTION
  {
    name: "Quần Thể Danh Thắng Tràng An",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Ninh Xuân, Huyện Hoa Lư, Ninh Bình",
    latitude: 20.2530,
    longitude: 105.9080,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Di sản Văn hóa và Thiên nhiên thế giới UNESCO kép đầu tiên của Đông Nam Á với hành trình đi đò xuyên qua 9 hang động ngập nước kỳ bí và thung lũng đá vôi non xanh nước biếc.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Thuyền nan lướt trên làn nước xanh ngọc bích phẳng lặng tại Tràng An" }
    ],
    openingHours: "07:00 - 17:00",
    tags: ["tràng an", "di sản unesco", "đi đò", "hang động", "hoa lư"],
    rating: 4.9,
    avgDuration: 180,
    features: { boatTour: true, unescoHeritage: true, caveExploration: true }
  },
  {
    name: "Hang Múa & Đỉnh Ngoạ Long",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Thôn Khê Hạ, Ninh Xuân, Hoa Lư, Ninh Bình",
    latitude: 20.2315,
    longitude: 105.9420,
    priceLevel: 2,
    avgPriceVnd: 100000,
    description: "Chinh phục 486 bậc thang đá uốn lượn tựa Vạn Lý Trường Thành thu nhỏ lên đỉnh núi Ngọa Long, phóng tầm mắt chiêm ngưỡng toàn cảnh dòng sông Ngô Đồng và thung lũng Tam Cốc.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Đỉnh Ngọa Long Hang Múa nhìn bao quát thung lũng lúa Tam Cốc tuyệt đẹp" }
    ],
    openingHours: "06:00 - 19:00",
    tags: ["hang múa", "ngọa long", "bậc thang đá", "check-in", "view đẹp nhất"],
    rating: 4.8,
    avgDuration: 120,
    features: { mountainClimbing: true, panoramicViewpoint: true, lotusPond: true }
  },
  {
    name: "Tam Cốc - Bích Động",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Xã Ninh Hải, Huyện Hoa Lư, Ninh Bình",
    latitude: 20.2160,
    longitude: 105.9370,
    priceLevel: 2,
    avgPriceVnd: 200000,
    description: "Được mệnh danh 'Nam thiên đệ nhị động' với trải nghiệm ngồi thuyền nan do người dân chèo bằng chân dọc theo dòng sông Ngô Đồng uốn lượn xuyên qua ba hang đá tự nhiên.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Dòng sông Ngô Đồng êm đềm chảy giữa cánh đồng lúa Tam Cốc" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["tam cốc", "bích động", "sông ngô đồng", "mùa lúa chín", "chèo đò chân"],
    rating: 4.7,
    avgDuration: 150,
    features: { traditionalFootRowing: true, cavePassage: true, historicPagoda: true }
  },
  {
    name: "Chùa Bái Đính Cổ & Tân Bái Đính",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Xã Gia Sinh, Huyện Gia Viễn, Ninh Bình",
    latitude: 20.2740,
    longitude: 105.8560,
    priceLevel: 1,
    avgPriceVnd: 100000,
    description: "Quần thể chùa Phật giáo nắm giữ nhiều kỷ lục nhất châu Á với hành lang 500 vị La Hán bằng đá xanh dài nhất, tượng Phật Thích Ca bằng đồng lớn nhất và Bảo tháp uy nghi.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Bảo Tháp chùa Bái Đính sừng sững giữa không gian thanh tịnh" }
    ],
    openingHours: "06:00 - 21:00",
    tags: ["chùa bái đính", "kỷ lục châu á", "tâm linh", "bảo tháp", "hành lang la hán"],
    rating: 4.8,
    avgDuration: 150,
    features: { electricCarService: true, spiritualPilgrimage: true, nightTour: true }
  },
  {
    name: "Cố Đô Hoa Lư (Đền Vua Đinh - Vua Lê)",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Xã Trường Yên, Huyện Hoa Lư, Ninh Bình",
    latitude: 20.2835,
    longitude: 105.9050,
    priceLevel: 1,
    avgPriceVnd: 20000,
    description: "Kinh đô đầu tiên của nhà nước phong kiến độc lập Đại Cồ Việt từ thế kỷ 10 thời vua Đinh Tiên Hoàng và Lê Đại Hành, bao bọc bởi vòng cung núi đá tự nhiên hiểm trở.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Đền thờ Vua Đinh Tiên Hoàng cổ kính giữa núi non Hoa Lư" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["cố đô hoa lư", "đền vua đinh", "vua lê", "lịch sử", "đại cồ việt"],
    rating: 4.6,
    avgDuration: 75,
    features: { ancientArchitecture: true, historicalSignificance: true }
  },
  {
    name: "Khu Bảo Tồn Thiên Nhiên Đầm Vân Long",
    category: "ATTRACTION",
    city: "Ninh Bình",
    address: "Xã Gia Vân, Huyện Gia Viễn, Ninh Bình",
    latitude: 20.3660,
    longitude: 105.8670,
    priceLevel: 1,
    avgPriceVnd: 100000,
    description: "Vùng đất ngập nước nội địa lớn nhất Bắc Bộ còn giữ trọn nét hoang sơ thanh bình, mặt nước phẳng lặng như gương phản chiếu vách núi nơi sinh sống của loài Voọc quần đùi trắng quý hiếm.",
    images: [
      { url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=1200&auto=format&fit=crop&q=80", caption: "Mặt nước phẳng lặng như tấm gương khổng lồ tại đầm ngập nước Vân Long" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["đầm vân long", "sinh thái", "voọc quần đùi trắng", "hoang sơ", "chèo thuyền"],
    rating: 4.7,
    avgDuration: 90,
    features: { biodiversityHaven: true, mirrorLake: true, boatTrip: true }
  },

  // RESTAURANT
  {
    name: "Nhà Hàng Dê Núi Chính Thư",
    category: "RESTAURANT",
    city: "Ninh Bình",
    address: "Thôn Khê Thượng, Ninh Xuân, Hoa Lư, Ninh Bình",
    latitude: 20.2600,
    longitude: 105.9150,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Nhà hàng chuyên thịt dê núi chăn thả tự nhiên ngon nức tiếng Ninh Bình với các món trứ danh: dê tái chanh bóp vừng, dê nướng tảng thơm phức và cơm cháy giòn rụm sốt dê.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Đặc sản thịt dê núi tái chanh và cơm cháy Ninh Bình" }
    ],
    openingHours: "08:30 - 21:30",
    tags: ["dê núi chính thư", "cơm cháy", "đặc sản ninh bình", "dê tái chanh"],
    rating: 4.6,
    avgDuration: 60,
    features: { goatSpecialty: true, spaciousDining: true, parking: true }
  },
  {
    name: "Nhà Hàng Thăng Long Ninh Bình",
    category: "RESTAURANT",
    city: "Ninh Bình",
    address: "Chi Phong, Trường Yên, Hoa Lư, Ninh Bình",
    latitude: 20.2520,
    longitude: 105.9120,
    priceLevel: 2,
    avgPriceVnd: 220000,
    description: "Nhà hàng rộng rãi ngay gần bến Tràng An phục vụ dê xào lăn, lẩu dê thuốc bắc và cơm cháy ruốc vàng giòn với hương vị chuẩn truyền thống miền Cố Đô.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bàn tiệc món ngon Cố Đô tại Nhà hàng Thăng Long" }
    ],
    openingHours: "09:00 - 22:00",
    tags: ["thăng long", "gần tràng an", "dê xào lăn", "cơm cháy ruốc"],
    rating: 4.6,
    avgDuration: 60,
    features: { groupFriendly: true, airConditionedRooms: true }
  },
  {
    name: "Chookie's Beer Garden Ninh Bình",
    category: "RESTAURANT",
    city: "Ninh Bình",
    address: "17 Lương Văn Tụy, Phúc Thành, TP. Ninh Bình",
    latitude: 20.2540,
    longitude: 105.9730,
    priceLevel: 2,
    avgPriceVnd: 130000,
    description: "Không gian vườn bia thư giãn thoáng mát giữa lòng thành phố phục vụ các món pizza nướng củi, burger, sinh tố tươi và các loại bia thủ công mát lạnh sau một ngày khám phá danh thắng.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Không gian vườn ấm cúng tại Chookie's Beer Garden" }
    ],
    openingHours: "09:00 - 23:00",
    tags: ["chookie's", "craft beer", "pizza nướng củi", "thư giãn", "tp ninh bình"],
    rating: 4.6,
    avgDuration: 60,
    features: { gardenSetting: true, craftBeer: true, vegetarianOptions: true }
  },

  // HOTEL
  {
    name: "Emeralda Resort Ninh Bình",
    category: "HOTEL",
    city: "Ninh Bình",
    address: "Khu bảo tồn Đầm Vân Long, Gia Vân, Gia Viễn, Ninh Bình",
    latitude: 20.3680,
    longitude: 105.8650,
    priceLevel: 4,
    avgPriceVnd: 2600000,
    description: "Khu nghỉ dưỡng 5 sao tái hiện trọn vẹn làng quê Bắc Bộ xưa với nhà ba gian mái ngói cổ truyền, vườn bưởi thơm ngát, hồ bơi bốn mùa nước nóng và dịch vụ spa đẳng cấp.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc làng quê Bắc Bộ thanh bình tại Emeralda Resort" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["emeralda", "resort 5 sao", "làng quê bắc bộ", "đầm vân long", "spa"],
    rating: 4.8,
    features: { indoorHeatedPool: true, outdoorPool: true, luxurySpa: true, bicycleRental: true }
  },
  {
    name: "Tam Coc Garden Resort",
    category: "HOTEL",
    city: "Ninh Bình",
    address: "Thôn Hải Nham, Ninh Hải, Hoa Lư, Ninh Bình",
    latitude: 20.2030,
    longitude: 105.9350,
    priceLevel: 4,
    avgPriceVnd: 3300000,
    description: "Khu nghỉ dưỡng sinh thái boutique ẩn mình giữa thảm lúa và những rặng núi đá vôi Tam Cốc, kết hợp tinh tế giữa phong cách truyền thống Việt Nam và tiêu chuẩn dịch vụ Pháp chuẩn mực.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Bể bơi xanh ngọc nhìn ra núi non điệp trùng tại Tam Coc Garden" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["tam coc garden", "boutique resort", "giữa đồng lúa", "yên tĩnh", "tinh tế"],
    rating: 4.9,
    features: { organicGarden: true, poolOverlookingFields: true, fineDining: true }
  },
  {
    name: "Ninh Binh Hidden Charm Hotel & Resort",
    category: "HOTEL",
    city: "Ninh Bình",
    address: "Số 9 Trung tâm Tam Cốc, Ninh Thắng, Hoa Lư, Ninh Bình",
    latitude: 20.2190,
    longitude: 105.9380,
    priceLevel: 3,
    avgPriceVnd: 1600000,
    description: "Khách sạn 4 sao cao cấp tọa lạc ngay cửa ngõ bến thuyền Tam Cốc, phòng ốc tiện nghi hiện đại có ban công ngắm nhìn núi đá và hồ bơi ngoài trời mát mẻ.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Khách sạn Hidden Charm sang trọng ngay trung tâm Tam Cốc" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["hidden charm", "tam cốc", "4 sao", "tiện nghi", "trung tâm"],
    rating: 4.7,
    features: { outdoorPool: true, fitnessCenter: true, restaurant: true }
  },

  // ACTIVITY
  {
    name: "Chèo Thuyền Kayak Vịnh Non Nước Tràng An",
    category: "ACTIVITY",
    city: "Ninh Bình",
    address: "Bến thuyền Tràng An, Hoa Lư, Ninh Bình",
    latitude: 20.2530,
    longitude: 105.9080,
    priceLevel: 2,
    avgPriceVnd: 350000,
    description: "Tự tay chèo chiếc kayak đôi len lỏi qua các vách núi đá vôi vút tầm mắt, tận hưởng cảm giác tự do lướt nhẹ trên làn nước trong vắt phẳng lặng nhìn thấy từng nhánh rong rêu dưới đáy.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Trải nghiệm chèo kayak giữa thiên nhiên kỳ vĩ Tràng An" }
    ],
    openingHours: "07:30 - 16:30",
    tags: ["kayak tràng an", "chèo thuyền", "trải nghiệm thiên nhiên", "thể thao nước"],
    rating: 4.8,
    avgDuration: 150,
    features: { kayakEquipment: true, lifeJacketIncluded: true, guidedSafety: true }
  },
  {
    name: "Đạp Xe Đồng Quê & Dạo Phố Cổ Hoa Lư Về Đêm",
    category: "ACTIVITY",
    city: "Ninh Bình",
    address: "Hồ Kỳ Lân, Phường Tân Thành, TP. Ninh Bình",
    latitude: 20.2570,
    longitude: 105.9760,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Đạp xe thong thả qua những nẻo đường làng Tam Cốc ngắm đàn trâu gặm cỏ thanh bình, buổi tối dạo bước ngắm hàng nghìn ngọn đèn lồng lung linh soi bóng hồ Kỳ Lân tại Phố Cổ Hoa Lư.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Phố cổ Hoa Lư rực rỡ sắc màu đèn lồng soi bóng hồ Kỳ Lân" }
    ],
    openingHours: "17:00 - 23:00",
    tags: ["phố cổ hoa lư", "đèn lồng", "hồ kỳ lân", "đạp xe", "đêm ninh bình"],
    rating: 4.7,
    avgDuration: 90,
    features: { bicycleRental: true, nightLighting: true, streetFood: true }
  },

  // ==========================================
  // QUY NHƠN (BÌNH ĐỊNH)
  // ==========================================
  // ATTRACTION
  {
    name: "Eo Gió Quy Nhơn",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9180,
    longitude: 109.2970,
    priceLevel: 1,
    avgPriceVnd: 25000,
    description: "Cung đường đi bộ ven sườn núi đá ngoạn mục ôm trọn eo biển hút gió lộng, nơi được ví như đảo Jeju của Việt Nam với làn nước biển trong xanh ngăn ngắt và ghềnh đá kỳ vĩ.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Cung đường ven biển uốn lượn ngoạn mục tại Eo Gió Quy Nhơn" }
    ],
    openingHours: "06:00 - 18:30",
    tags: ["eo gió", "nhơn lý", "cung đường biển", "check-in", "gió lộng"],
    rating: 4.8,
    avgDuration: 90,
    features: { coastalWalkway: true, scenicLookout: true, seaView: true }
  },
  {
    name: "Bãi Tắm Kỳ Co",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9290,
    longitude: 109.3080,
    priceLevel: 2,
    avgPriceVnd: 140000,
    description: "Bãi biển được mệnh danh 'Maldives của Việt Nam' với bờ cát trắng phau uốn cong mềm mại, làn nước biển hai màu trong vắt nhìn thấu đáy và cây cầu gỗ vươn dài ra biển.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Làn nước trong xanh hai màu tuyệt đẹp tại bãi biển Kỳ Co" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["kỳ co", "maldives việt nam", "biển đẹp", "cát trắng", "tắm biển"],
    rating: 4.8,
    avgDuration: 180,
    features: { beachAccess: true, speedBoatDock: true, freshWaterShowers: true }
  },
  {
    name: "Khu Di Tích Ghềnh Ráng Tiên Sa & Bãi Trứng",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "6 Hàn Mặc Tử, Phường Ghềnh Ráng, TP. Quy Nhơn, Bình Định",
    latitude: 13.7485,
    longitude: 109.2185,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Thắng cảnh bãi đá trứng Hoàng Hậu với hàng triệu viên đá cuội nhẵn bóng như quả trứng khổng lồ, nơi an nghỉ của nhà thơ tài hoa bạc mệnh Hàn Mặc Tử.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Bãi đá trứng tròn xoe kỳ lạ bên bờ biển Ghềnh Ráng" }
    ],
    openingHours: "07:00 - 19:00",
    tags: ["ghềnh ráng", "bãi đá trứng", "hàn mặc tử", "tiên sa", "miễn phí"],
    rating: 4.6,
    avgDuration: 60,
    features: { freeEntrance: true, poetMemorial: true, stoneBeach: true }
  },
  {
    name: "Tháp Đôi Chăm Pa Quy Nhơn",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Đường Trần Hưng Đạo, Phường Đống Đa, TP. Quy Nhơn, Bình Định",
    latitude: 13.7915,
    longitude: 109.2130,
    priceLevel: 1,
    avgPriceVnd: 20000,
    description: "Cặp tháp Chăm cổ kính xây dựng từ cuối thế kỷ 12 mang phong cách nghệ thuật Angkor Khmer độc đáo với các bức phù điêu vũ nữ Apsara và linh thú Garuda tinh xảo.",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Cụm Tháp Đôi Chăm Pa cổ kính giữa công viên rợp bóng dừa" }
    ],
    openingHours: "07:00 - 18:00",
    tags: ["tháp đôi", "chăm pa", "di tích", "kiến trúc cổ", "tp quy nhơn"],
    rating: 4.6,
    avgDuration: 45,
    features: { champaHeritage: true, photographyAllowed: true }
  },
  {
    name: "Chùa Ông Núi (Linh Phong Thiền Tự)",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Cát Tiến, Huyện Phù Cát, Bình Định",
    latitude: 13.9780,
    longitude: 109.2220,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Ngôi cổ tự linh thiêng trên đỉnh núi Chóp Vung nổi bật với đại tượng Phật Thích Ca ngồi cao 69 mét lớn nhất Đông Nam Á, phóng tầm mắt bao quát toàn bộ vịnh biển Quy Nhơn.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Đại tượng Phật ngồi khổng lồ trên đỉnh núi hướng mặt ra biển Đông" }
    ],
    openingHours: "06:00 - 18:00",
    tags: ["chùa ông núi", "tượng phật ngồi", "linh phong", "tâm linh", "view biển"],
    rating: 4.7,
    avgDuration: 90,
    features: { giantBuddhaStatue: true, panoramicSeaView: true, freeEntrance: true }
  },
  {
    name: "Đảo Hòn Khô (Cù Lao Hòn Khô)",
    category: "ATTRACTION",
    city: "Quy Nhơn",
    address: "Xã Nhơn Hải, TP. Quy Nhơn, Bình Định",
    latitude: 13.7660,
    longitude: 109.3020,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Hòn đảo mộc mạc hoang sơ với cây cầu gỗ men theo vách đá sát mép nước biển trong veo và con đường cát xuyên biển lộ ra kỳ ảo khi thủy triều rút.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Cây cầu gỗ ôm sát vách đá nhìn xuống làn nước ngọc bích Hòn Khô" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["hòn khô", "cầu gỗ", "lặn san hô", "nhơn hải", "con đường xuyên biển"],
    rating: 4.6,
    avgDuration: 120,
    features: { woodenBridgeWalk: true, coralReefSnorkel: true }
  },

  // RESTAURANT
  {
    name: "Bún Chả Cá Thu Thảo",
    category: "RESTAURANT",
    city: "Quy Nhơn",
    address: "261 Nguyễn Huệ, Phường Trần Phú, TP. Quy Nhơn, Bình Định",
    latitude: 13.7710,
    longitude: 109.2310,
    priceLevel: 1,
    avgPriceVnd: 45000,
    description: "Tô bún chả cá trứ danh xứ Nẫu với nước dùng thanh ngọt nấu từ xương cá biển và dứa cà chua, chả cá thu chiên dai giòn ăn kèm hành ngâm chua ngọt giải ngấy.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún chả cá thu Quy Nhơn đậm đà ngọt thanh nước lèo" }
    ],
    openingHours: "06:00 - 21:00",
    tags: ["bún chả cá", "thu thảo", "đặc sản quy nhơn", "ăn sáng"],
    rating: 4.6,
    avgDuration: 40,
    features: { authenticLocal: true, fastService: true }
  },
  {
    name: "Bánh Xèo Tôm Nhảy Gia Vỹ",
    category: "RESTAURANT",
    city: "Quy Nhơn",
    address: "14 Diên Hồng, Phường Lê Hồng Phong, TP. Quy Nhơn, Bình Định",
    latitude: 13.7750,
    longitude: 109.2240,
    priceLevel: 1,
    avgPriceVnd: 60000,
    description: "Bánh xèo vỏ giòn rụm đúc từ những con tôm đất tươi roi rói còn nhảy tanh tách, cuốn kèm bánh tráng Bình Định, rau mầm cải cay và chén nước mắm xoài ớt tỏi đậm vị.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Bánh xèo tôm nhảy vàng ruộm giòn tan đặc sản Bình Định" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["bánh xèo tôm nhảy", "gia vỹ", "đặc sản bình định", "món ngon quy nhơn"],
    rating: 4.7,
    avgDuration: 45,
    features: { freshJumpingShrimp: true, localFavorite: true }
  },
  {
    name: "Surf Bar Quy Nhơn",
    category: "RESTAURANT",
    city: "Quy Nhơn",
    address: "Bãi biển Xuân Diệu, Phường Lê Lợi, TP. Quy Nhơn, Bình Định",
    latitude: 13.7690,
    longitude: 109.2330,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Quán bar cà phê gỗ phong cách vintage đặt bàn ghế trực tiếp trên bãi cát mịn sát mép sóng biển, nơi ngắm trọn vẹn bờ vịnh Quy Nhơn lung linh ánh đèn và thưởng thức đồ uống mát lạnh.",
    images: [
      { url: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=1200&auto=format&fit=crop&q=80", caption: "Bàn cafe trên bãi cát biển lung linh ánh đèn đêm tại Surf Bar" }
    ],
    openingHours: "08:00 - 23:30",
    tags: ["surf bar", "cafe bãi cát", "ngắm biển đêm", "xuân diệu", "check-in"],
    rating: 4.7,
    avgDuration: 60,
    features: { beachfrontSeating: true, nightVibes: true, cocktailAndCoffee: true }
  },

  // HOTEL
  {
    name: "FLC Luxury Resort Quy Nhơn",
    category: "HOTEL",
    city: "Quy Nhơn",
    address: "Khu du lịch Nhơn Lý - Cát Tiến, Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9050,
    longitude: 109.2880,
    priceLevel: 4,
    avgPriceVnd: 3100000,
    description: "Quần thể nghỉ dưỡng 5 sao ven biển Nhơn Lý với sân golf links 36 hố tiêu chuẩn quốc tế, hồ bơi ngoài trời kéo dài ôm trọn bãi biển và dịch vụ spa thư giãn đỉnh cao.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Bể bơi kéo dài hướng ra bãi biển Nhơn Lý tại FLC Luxury Resort" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["flc quy nhơn", "resort 5 sao", "sân golf", "nhơn lý", "bãi biển riêng"],
    rating: 4.8,
    features: { privateBeach: true, championshipGolfCourse: true, massivePool: true, spa: true }
  },
  {
    name: "Anya Premier Hotel Quy Nhơn",
    category: "HOTEL",
    city: "Quy Nhơn",
    address: "44 An Dương Vương, Phường Nguyễn Văn Cừ, TP. Quy Nhơn, Bình Định",
    latitude: 13.7600,
    longitude: 109.2220,
    priceLevel: 3,
    avgPriceVnd: 1500000,
    description: "Khách sạn 5 sao mặt tiền biển đường An Dương Vương trung tâm thành phố với kiến trúc hiện đại, hồ bơi chân mây ngắm biển và ẩm thực hải sản phong phú.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Khách sạn 5 sao Anya Premier ngắm trọn vẹn biển Quy Nhơn" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["anya premier", "khách sạn 5 sao", "mặt biển", "hồ bơi chân mây"],
    rating: 4.8,
    features: { infinityPool: true, rooftopBar: true, beachAccess: true }
  },

  // ACTIVITY
  {
    name: "Tour Cano Kỳ Co - Lặn Ngắm San Hô Bãi Dứa",
    category: "ACTIVITY",
    city: "Quy Nhơn",
    address: "Cảng ca-nô Nhơn Lý, Xã Nhơn Lý, TP. Quy Nhơn, Bình Định",
    latitude: 13.9160,
    longitude: 109.2950,
    priceLevel: 2,
    avgPriceVnd: 450000,
    description: "Cano rẽ sóng lướt nhanh đến bãi tắm Kỳ Co, tắm biển nước trong xanh ngọc bích, sau đó cano đưa đến Bãi Dứa lặn ngắm rạn san hô tự nhiên và thưởng thức bữa tiệc hải sản 8 món làng chài.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Cano cao tốc lướt sóng ra bãi tắm Kỳ Co và lặn ngắm san hô Bãi Dứa" }
    ],
    openingHours: "07:30 - 15:30",
    tags: ["tour cano kỳ co", "lặn san hô", "bãi dứa", "hải sản nhơn lý"],
    rating: 4.8,
    avgDuration: 240,
    features: { speedBoatRide: true, snorkelingEquip: true, seafoodLunchIncluded: true }
  },
  {
    name: "Trượt Cát Phương Mai & Dã Ngoại Trung Lương",
    category: "ACTIVITY",
    city: "Quy Nhơn",
    address: "Xã Nhơn Lý & Xã Cát Tiến, Phù Cát, Bình Định",
    latitude: 13.8820,
    longitude: 109.2740,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Trải nghiệm cảm giác phấn khích trượt cát từ độ cao gần 100m trên đồi cát Phương Mai mịn màng, ghé thung lũng dã ngoại Trung Lương chụp ảnh lều trại bãi biển thơ mộng.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Đồi cát Phương Mai vàng óng ả trải dài ngút ngàn" }
    ],
    openingHours: "06:00 - 18:00",
    tags: ["đồi cát phương mai", "trượt cát", "trung lương", "cắm trại", "dã ngoại"],
    rating: 4.6,
    avgDuration: 120,
    features: { sandBoarding: true, campingSite: true, beachCafe: true }
  },

  // ==========================================
  // VŨNG TÀU (BÀ RỊA - VŨNG TÀU)
  // ==========================================
  // ATTRACTION
  {
    name: "Tượng Chúa Kitô Vua Vũng Tàu",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "Đỉnh Núi Nhỏ, Phường 2, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3260,
    longitude: 107.0845,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bức tượng Chúa dang tay lớn nhất châu Á cao 32 mét tọa lạc trên đỉnh Núi Nhỏ, leo gần 1.000 bậc thang đá và bước ra hai cánh tay tượng để ngắm trọn vẹn biển xanh và toàn cảnh thành phố.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Tượng Chúa dang tay sừng sững trên đỉnh Núi Nhỏ đón gió biển" }
    ],
    openingHours: "07:00 - 17:00",
    tags: ["tượng chúa kito", "núi nhỏ", "kỷ lục châu á", "ngắm cảnh", "miễn phí"],
    rating: 4.8,
    avgDuration: 120,
    features: { freeEntrance: true, panoramicSeaView: true, iconicLandmark: true }
  },
  {
    name: "Ngọn Hải Đăng Cổ Vũng Tàu",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "Đỉnh Núi Nhỏ, Phường 2, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3340,
    longitude: 107.0760,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Một trong những ngọn hải đăng cổ nhất Việt Nam do người Pháp xây dựng năm 1862 với tháp trụ tròn sơn trắng cao 18m, điểm dừng chân lý tưởng ăn trứng gà lòng đào và yaourt Cô Tiên.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Ngọn hải đăng trắng muốt cổ kính vươn cao trên đỉnh núi" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["hải đăng vũng tàu", "núi nhỏ", "yaourt cô tiên", "cổ kính", "ngắm hoàng hôn"],
    rating: 4.7,
    avgDuration: 60,
    features: { historicLighthouse: true, scenicLookout: true, freeEntrance: true }
  },
  {
    name: "Mũi Nghinh Phong & Cổng Trời",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "Số 1 Đường Hạ Long, Phường 2, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3210,
    longitude: 107.0810,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Mũi đất vươn dài ra biển đón gió lộng bốn mùa với chiếc 'Cổng Trời' màu vàng rực rỡ nổi bật giữa nền biển xanh ngắt, phía sau là núi đá hùng vĩ và bãi biển Ô Quắn hoang sơ.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Cổng Trời Mũi Nghinh Phong nhìn thẳng ra biển cả bao la" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["mũi nghinh phong", "cổng trời", "đón gió", "check-in", "miễn phí"],
    rating: 4.7,
    avgDuration: 60,
    features: { seaBreezeCape: true, photoSpot: true, freeEntrance: true }
  },
  {
    name: "Bạch Dinh (Villa Blanche)",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "10 Trần Phú, Phường 1, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3470,
    longitude: 107.0680,
    priceLevel: 1,
    avgPriceVnd: 20000,
    description: "Dinh thự màu trắng thanh nhã mang kiến trúc La Mã Pháp cuối thế kỷ 19 nép mình bên sườn Núi Lớn, từng là nơi nghỉ mát của Toàn quyền Paul Doumer và lưu đày vua Thành Thái.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Bạch Dinh cổ kính ẩn hiện sau rặng sứ hoa trắng nở rộ" }
    ],
    openingHours: "07:30 - 17:30",
    tags: ["bạch dinh", "villa blanche", "kiến trúc pháp", "núi lớn", "lịch sử"],
    rating: 4.6,
    avgDuration: 75,
    features: { historicVilla: true, antiqueCollection: true, plumeriaGarden: true }
  },
  {
    name: "Bãi Sau Vũng Tàu (Bãi Thùy Vân)",
    category: "ATTRACTION",
    city: "Vũng Tàu",
    address: "Đường Thùy Vân, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3380,
    longitude: 107.0920,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bãi tắm dài hơn 8km nổi tiếng nhất thành phố biển với dải cát thoai thoải phẳng mịn, rặng phi lao xanh rì chắn gió và sóng biển êm dịu quanh năm cho du khách tắm biển.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bờ biển Bãi Sau sóng vỗ êm đềm trải dài tít tắp" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi sau", "thùy vân", "tắm biển", "cát thoai thoải", "trung tâm du lịch"],
    rating: 4.6,
    avgDuration: 120,
    features: { sandyBeach: true, lifeguardOnDuty: true, watersports: true }
  },

  // RESTAURANT
  {
    name: "Bánh Khọt Cô Ba Vũng Tàu",
    category: "RESTAURANT",
    city: "Vũng Tàu",
    address: "1 Hoàng Hoa Thám, Phường 3, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3430,
    longitude: 107.0830,
    priceLevel: 1,
    avgPriceVnd: 75000,
    description: "Thương hiệu bánh khọt danh tiếng trong không gian sân vườn hoài cổ, chiếc bánh khọt vàng ươm giòn rụm nhân tôm biển tươi rói cuốn xà lách, cải bẹ xanh chấm nước mắm pha ngọt.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Dĩa bánh khọt giòn rụm nhân tôm tươi Cô Ba Vũng Tàu" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["bánh khọt", "cô ba vũng tàu", "đặc sản vũng tàu", "tôm tươi"],
    rating: 4.6,
    avgDuration: 45,
    features: { airConditioning: true, spaciousGarden: true, parking: true }
  },
  {
    name: "Nhà Hàng Hải Sản Gành Hào 1",
    category: "RESTAURANT",
    city: "Vũng Tàu",
    address: "03 Trần Phú, Phường 5, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3540,
    longitude: 107.0620,
    priceLevel: 2,
    avgPriceVnd: 350000,
    description: "Nhà hàng hải sản mặt biển đẹp bậc nhất Vũng Tàu với view sóng vỗ sát mép kè đá, ngắm hoàng hôn buông đỏ rực và thưởng thức hào nướng phô mai, mực một nắng nướng sa tế.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bàn tiệc hải sản sát mép biển ngắm hoàng hôn tại Gành Hào" }
    ],
    openingHours: "10:00 - 23:00",
    tags: ["gành hào", "hải sản tươi sống", "view biển trần phú", "ngắm hoàng hôn"],
    rating: 4.7,
    avgDuration: 90,
    features: { romanticSeaview: true, sunsetLocation: true, valetParking: true }
  },
  {
    name: "Quán Ốc Tự Nhiên 2",
    category: "RESTAURANT",
    city: "Vũng Tàu",
    address: "34 Trần Phú, Phường 1, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3520,
    longitude: 107.0640,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Địa chỉ ăn ốc và hải sản tươi sống giá cả bình dân rất được lòng du khách và người bản địa, vị trí sát biển gió thổi mát rượi với hàng chục loại ốc hương, sò điệp, mực trứng tươi.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Đĩa ốc hương xào bơ tỏi thơm nức mũi sát bờ biển" }
    ],
    openingHours: "11:00 - 23:00",
    tags: ["ốc tự nhiên", "hải sản bình dân", "bờ biển trần phú", "ngon rẻ"],
    rating: 4.6,
    avgDuration: 60,
    features: { seafrontDining: true, freshShellfish: true }
  },

  // HOTEL
  {
    name: "The Imperial Hotel Vung Tau",
    category: "HOTEL",
    city: "Vũng Tàu",
    address: "159 Thùy Vân, Phường Thắng Tam, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3420,
    longitude: 107.0910,
    priceLevel: 4,
    avgPriceVnd: 2800000,
    description: "Khách sạn 5 sao mang phong cách quý tộc Victoria Anh duy nhất tại Vũng Tàu, có cầu bộ hành độc quyền nối thẳng sang câu lạc bộ bãi biển Imperial Beach Club riêng biệt.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc lâu đài cổ điển tráng lệ của The Imperial Hotel Vung Tau" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["the imperial", "khách sạn 5 sao", "phong cách hoàng gia", "bãi sau", "beach club"],
    rating: 4.8,
    features: { privateBeachClub: true, pedestrianBridge: true, luxuryPool: true, spa: true }
  },
  {
    name: "Marina Bay Vung Tau Resort & Spa",
    category: "HOTEL",
    city: "Vũng Tàu",
    address: "115 Trần Phú, Phường 5, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3850,
    longitude: 107.0540,
    priceLevel: 4,
    avgPriceVnd: 2400000,
    description: "Khu nghỉ dưỡng 5 sao ven biển đường Trần Phú thanh bình với hồ bơi vô cực tràn bờ ngắm hoàng hôn buông xuống mặt biển tuyệt đẹp và không gian yên tĩnh thư thái.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Hồ bơi vô cực ngắm hoàng hôn phẳng lặng tại Marina Bay Resort" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["marina bay", "resort 5 sao", "hồ bơi vô cực", "trần phú", "yên bình"],
    rating: 4.8,
    features: { infinityPool: true, waterfrontVillas: true, luxurySpa: true }
  },

  // ACTIVITY
  {
    name: "Cáp Treo & Khu Du Lịch Hồ Mây Park",
    category: "ACTIVITY",
    city: "Vũng Tàu",
    address: "1A Trần Phú, Phường 1, TP. Vũng Tàu, Bà Rịa - Vũng Tàu",
    latitude: 10.3550,
    longitude: 107.0700,
    priceLevel: 2,
    avgPriceVnd: 400000,
    description: "Tuyến cáp treo vượt núi lên đỉnh Núi Lớn với tổ hợp công viên nước trên cao, đường trượt Alpine Coaster xuyên rừng, vườn thú sinh thái và show nhạc nước Hồ Mây Grand Show.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Cáp treo Hồ Mây lướt qua sườn núi ngắm toàn cảnh thành phố biển" }
    ],
    openingHours: "07:30 - 22:00",
    tags: ["hồ mây park", "cáp treo núi lớn", "công viên nước", "vui chơi giải trí"],
    rating: 4.6,
    avgDuration: 240,
    features: { cableCarRide: true, waterParkIncluded: true, mountainCoaster: true }
  },
  {
    name: "Chợ Đêm Ẩm Thực Vũng Tàu & Dạo Phố Biển",
    category: "ACTIVITY",
    city: "Vũng Tàu",
    address: "Sau lưng khách sạn Imperial, Thắng Tam, TP. Vũng Tàu",
    latitude: 10.3415,
    longitude: 107.0935,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Khu chợ đêm hải sản sáng đèn rực rỡ với hàng loạt món nướng: tôm hùm nướng phô mai, mực trứng nướng than, bạch tuộc sa tế cay xé lưỡi và dạo mát phố biển Thùy Vân về đêm.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Các quầy hải sản nướng thơm nức mũi tại chợ đêm Vũng Tàu" }
    ],
    openingHours: "18:00 - 01:00",
    tags: ["chợ đêm vũng tàu", "hải sản đêm", "thắng tam", "phố ẩm thực"],
    rating: 4.5,
    avgDuration: 90,
    features: { nightMarket: true, streetSeafood: true }
  },

  // ==========================================
  // HẠ LONG (QUẢNG NINH)
  // ==========================================
  // ATTRACTION
  {
    name: "Quần Thể Vịnh Hạ Long",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Vịnh Bắc Bộ, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9100,
    longitude: 107.0900,
    priceLevel: 2,
    avgPriceVnd: 290000,
    description: "Kỳ quan thiên nhiên thế giới UNESCO với gần 2.000 hòn đảo đá vôi muôn hình vạn trạng nhô lên giữa mặt nước xanh như ngọc bích, ẩn chứa hệ thống hang động thạch nhũ kỳ vĩ.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Hàng nghìn hòn đảo đá vôi kỳ vĩ soi bóng làn nước xanh ngọc vịnh Hạ Long" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["vịnh hạ long", "di sản unesco", "kỳ quan thế giới", "đảo đá vôi", "du thuyền"],
    rating: 4.9,
    avgDuration: 240,
    features: { unescoWorldHeritage: true, boatCruising: true, caveExploration: true }
  },
  {
    name: "Bảo Tàng Quảng Ninh",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Đường Trần Quốc Nghiễn, Hồng Gai, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9500,
    longitude: 107.1020,
    priceLevel: 1,
    avgPriceVnd: 40000,
    description: "Kiệt tác kiến trúc hiện đại bằng kính đen nguyên khối phản chiếu làn nước vịnh biển như viên ngọc trai đen huyền bí, trưng bày hệ sinh thái biển, lịch sử ngành than và văn hóa các dân tộc.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Khối kiến trúc kính đen ấn tượng của Bảo tàng Quảng Ninh bên bờ vịnh" }
    ],
    openingHours: "08:00 - 17:00 (Nghỉ Thứ Hai)",
    tags: ["bảo tàng quảng ninh", "viên ngọc đen", "kiến trúc độc đáo", "lịch sử than đá"],
    rating: 4.8,
    avgDuration: 90,
    features: { architecturalIcon: true, indoorAirConditioned: true, photoHotspot: true }
  },
  {
    name: "Đảo Ti Tốp & Hang Sửng Sốt",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Vùng lõi Di sản Vịnh Hạ Long, Quảng Ninh",
    latitude: 20.8600,
    longitude: 107.0900,
    priceLevel: 2,
    avgPriceVnd: 290000,
    description: "Leo hơn 400 bậc thang lên đỉnh đảo Ti Tốp ngắm trọn vẹn góc nhìn 360 độ đẹp nhất vịnh Hạ Long, kết hợp khám phá hang Sửng Sốt với vòm hang khổng lồ thạch nhũ lung linh.",
    images: [
      { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80", caption: "Góc ngắm 360 độ vịnh biển từ trên đỉnh đài quan sát đảo Ti Tốp" }
    ],
    openingHours: "07:30 - 17:00",
    tags: ["đảo ti tốp", "hang sửng sốt", "view 360 độ", "thạch nhũ", "tắm biển"],
    rating: 4.9,
    avgDuration: 150,
    features: { panoramicLookout: true, magnificentCave: true, crescentBeach: true }
  },
  {
    name: "Bãi Biển Bãi Cháy",
    category: "ATTRACTION",
    city: "Hạ Long",
    address: "Đường bao biển Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9570,
    longitude: 107.0420,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Bãi tắm nhân tạo cát trắng mịn trải dài hơn 1km bên bờ vịnh trong xanh, rợp bóng dừa mát mẻ cùng phố đi bộ ẩm thực và các quán cà phê ngắm biển lộng gió.",
    images: [
      { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80", caption: "Bãi tắm cát trắng sạch đẹp Bãi Cháy hướng nhìn ra vịnh" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bãi cháy", "bãi biển trung tâm", "cát trắng", "dạo mát", "miễn phí"],
    rating: 4.6,
    avgDuration: 90,
    features: { freeBeachAccess: true, coconutTrees: true, promenadeWalk: true }
  },

  // RESTAURANT
  {
    name: "Chả Mực Thoan (Chợ Hạ Long 1)",
    category: "RESTAURANT",
    city: "Hạ Long",
    address: "Kiot 36-37 Chợ Hạ Long 1, Hồng Gai, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9530,
    longitude: 107.0850,
    priceLevel: 1,
    avgPriceVnd: 90000,
    description: "Thương hiệu chả mực giã tay truyền thống lâu đời nức tiếng nhất Quảng Ninh, miếng chả mực chiên vàng phồng giòn sần sật thơm nức hương vị mực mai biển Cô Tô.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Miếng chả mực giã tay vàng ruộm giòn sần sật đặc sản Hạ Long" }
    ],
    openingHours: "06:30 - 18:30",
    tags: ["chả mực thoan", "chợ hạ long 1", "đặc sản quảng ninh", "giã tay truyền thống"],
    rating: 4.8,
    avgDuration: 30,
    features: { handmadeSpecialty: true, authenticLocal: true }
  },
  {
    name: "Nhà Hàng Cua Vàng Bãi Cháy",
    category: "RESTAURANT",
    city: "Hạ Long",
    address: "32 Phan Chu Trinh, Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9580,
    longitude: 107.0340,
    priceLevel: 2,
    avgPriceVnd: 350000,
    description: "Nhà hàng hải sản cao cấp trứ danh với món lẩu cua biển nấu trong nồi đất nung gia truyền, thịt cua chắc ngọt tự nhiên cùng các món ốc tu hài, cá song hấp xì dầu tươi rói.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Nồi lẩu cua vàng đất nung bốc khói thơm lừng đặc trưng" }
    ],
    openingHours: "10:00 - 22:30",
    tags: ["cua vàng", "lẩu cua đất nung", "bãi cháy", "hải sản cao cấp"],
    rating: 4.7,
    avgDuration: 90,
    features: { clayPotCrabHotpot: true, luxuryDining: true, parking: true }
  },
  {
    name: "Quán Bún Bề Bề Cầu Trắng",
    category: "RESTAURANT",
    city: "Hạ Long",
    address: "Phố Cầu Trắng, Phường Hồng Hà, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9480,
    longitude: 107.1120,
    priceLevel: 1,
    avgPriceVnd: 60000,
    description: "Bát bún bề bề đậm đà nước dùng cua biển ngọt thanh với những con bề bề bóc nõn thịt chắc nịch, kèm chả mực giòn thơm và rau muống chẻ xanh mát.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Tô bún bề bề đầy đặn bóc nõn tươi rói ngọt lịm" }
    ],
    openingHours: "06:00 - 14:00",
    tags: ["bún bề bề", "cầu trắng", "ẩm thực hạ long", "ăn sáng"],
    rating: 4.6,
    avgDuration: 40,
    features: { localSeafoodNoodles: true, quickBreakfast: true }
  },

  // HOTEL
  {
    name: "Vinpearl Resort & Spa Hạ Long",
    category: "HOTEL",
    city: "Hạ Long",
    address: "Đảo Rều, Phường Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9550,
    longitude: 107.0250,
    priceLevel: 4,
    avgPriceVnd: 3300000,
    description: "Khu nghỉ dưỡng 5 sao xây dựng hoàn toàn biệt lập trên đảo Rều với 4 mặt nhìn ra kỳ quan vịnh biển, kiến trúc lâu đài châu Âu tráng lệ và bãi tắm riêng tư yên tĩnh.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Lâu đài nghỉ dưỡng Vinpearl 4 mặt hướng vịnh trên đảo Rều" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["vinpearl hạ long", "đảo rều", "resort biệt lập", "5 sao", "view vịnh"],
    rating: 4.9,
    features: { privateIslandResort: true, speedboatTransfer: true, outdoorPool: true, privateBeach: true }
  },
  {
    name: "Novotel Ha Long Bay",
    category: "HOTEL",
    city: "Hạ Long",
    address: "160 Đường Hạ Long, Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9585,
    longitude: 107.0390,
    priceLevel: 3,
    avgPriceVnd: 1700000,
    description: "Khách sạn 4 sao quốc tế ngay trung tâm Bãi Cháy với tầm nhìn ôm trọn vịnh Hạ Long, hồ bơi ngoài trời nhìn ra biển và vị trí đắc địa gần công viên Sun World.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Hồ bơi ngoài trời thoáng đãng nhìn ra vịnh tại Novotel Ha Long" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["novotel hạ long", "4 sao quốc tế", "bãi cháy", "gần sun world"],
    rating: 4.8,
    features: { seaviewRooms: true, outdoorPool: true, fitnessCenter: true }
  },

  // ACTIVITY
  {
    name: "Sun World Hạ Long Complex",
    category: "ACTIVITY",
    city: "Hạ Long",
    address: "Đường Hạ Long, Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9580,
    longitude: 107.0520,
    priceLevel: 2,
    avgPriceVnd: 350000,
    description: "Tổ hợp vui chơi giải trí hàng đầu với Cáp treo Nữ Hoàng vượt biển 2 tầng giữ kỷ lục thế giới, Vòng quay Mặt Trời Sun Wheel ngắm toàn cảnh đêm Hạ Long và công viên nước lốc xoáy Typhoon.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Cáp treo Nữ Hoàng vượt biển nối liền Bãi Cháy với đỉnh đồi Ba Đèo" }
    ],
    openingHours: "09:00 - 22:00",
    tags: ["sun world hạ long", "cáp treo nữ hoàng", "vòng quay mặt trời", "công viên rồng"],
    rating: 4.8,
    avgDuration: 240,
    features: { recordCableCar: true, giantFerrisWheel: true, themeParks: true }
  },
  {
    name: "Du Thuyền Ngủ Đêm 5 Sao Vịnh Hạ Long",
    category: "ACTIVITY",
    city: "Hạ Long",
    address: "Cảng Quốc Tế Tuần Châu, TP. Hạ Long, Quảng Ninh",
    latitude: 20.9250,
    longitude: 106.9850,
    priceLevel: 4,
    avgPriceVnd: 2800000,
    description: "Hành trình nghỉ dưỡng 2 ngày 1 đêm đẳng cấp trên du thuyền lướt nhẹ giữa lòng di sản, trải nghiệm chèo kayak luồn hang Luồn, tập Thái Cực Quyền đón bình minh và tiệc trà chiều hoàng hôn.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Du thuyền sang trọng bồng bềnh giữa vùng biển kỳ quan Hạ Long" }
    ],
    openingHours: "Nhận khách từ 11:30",
    tags: ["du thuyền 5 sao", "ngủ đêm vịnh hạ long", "kayak hang luồn", "hoàng hôn"],
    rating: 4.9,
    avgDuration: 1440,
    features: { luxuryCabin: true, fullBoardMeals: true, kayakIncluded: true, sunsetParty: true }
  },

  // ==========================================
  // CẦN THƠ (TÂY ĐÔ - MIỀN TÂY SÔNG NƯỚC)
  // ==========================================
  // ATTRACTION
  {
    name: "Bến Ninh Kiều & Cầu Tình Yêu Cần Thơ",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Đường Hai Bà Trưng, Phường Tân An, Quận Ninh Kiều, Cần Thơ",
    latitude: 10.0335,
    longitude: 105.7875,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Biểu tượng thi ca sông nước xứ Tây Đô bên bờ ngã ba sông Hậu với công viên tượng Bác uy nghiêm và cầu đi bộ ánh sao hình đóa hoa sen uốn lượn rực rỡ sắc màu về đêm.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Cầu đi bộ ánh sao Bến Ninh Kiều lung linh soi bóng dòng sông Hậu" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["bến ninh kiều", "cầu tình yêu", "biểu tượng cần thơ", "sông hậu", "miễn phí"],
    rating: 4.8,
    avgDuration: 90,
    features: { riverPromenade: true, nightLighting: true, freeEntrance: true }
  },
  {
    name: "Chợ Nổi Cái Răng",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Ngã ba sông Cái Răng, Quận Cái Răng, Cần Thơ",
    latitude: 10.0055,
    longitude: 105.7470,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Di sản văn hóa phi vật thể quốc gia lưu giữ trọn vẹn nét văn hóa thương hồ sông nước độc đáo với hàng trăm ghe thuyền chở đầy hoa quả nông sản và cây bẹo quảng cáo đặc trưng.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Ghe thuyền tấp nập mua bán trái cây buổi sớm tại chợ nổi Cái Răng" }
    ],
    openingHours: "05:00 - 09:00 (Sáng sớm nhộn nhịp nhất)",
    tags: ["chợ nổi cái răng", "văn hóa thương hồ", "cây bẹo", "hủ tiếu lắc", "sông nước"],
    rating: 4.8,
    avgDuration: 120,
    features: { floatingMarket: true, morningOnly: true, boatAccessOnly: true }
  },
  {
    name: "Nhà Cổ Bình Thủy (Kiến Trúc Pháp - Việt)",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "144 Bùi Hữu Nghĩa, Phường Bình Thủy, Quận Bình Thủy, Cần Thơ",
    latitude: 10.0760,
    longitude: 105.7490,
    priceLevel: 1,
    avgPriceVnd: 30000,
    description: "Ngôi nhà cổ 5 gian 2 mái trên 150 năm tuổi của gia tộc họ Dương mang đậm phong cách kiến trúc giao thoa Đông - Tây tinh xảo, từng là bối cảnh nổi tiếng của bộ phim L'Amant (Người Tình).",
    images: [
      { url: "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?w=1200&auto=format&fit=crop&q=80", caption: "Kiến trúc giao thoa Pháp - Việt lộng lẫy tại Nhà cổ Bình Thủy" }
    ],
    openingHours: "08:00 - 17:30",
    tags: ["nhà cổ bình thủy", "người tình", "kiến trúc cổ", "di sản", "gia tộc họ dương"],
    rating: 4.7,
    avgDuration: 60,
    features: { heritageArchitecture: true, antiqueCollection: true, guidedStory: true }
  },
  {
    name: "Làng Du Lịch Sinh Thái Cồn Sơn",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Bùi Hữu Nghĩa, Quận Bình Thủy, Cần Thơ",
    latitude: 10.0910,
    longitude: 105.7530,
    priceLevel: 1,
    avgPriceVnd: 50000,
    description: "Ốc đảo xanh mướt giữa dòng sông Hậu nổi danh với mô hình làm du lịch cộng đồng: xem màn trình diễn độc nhất vô nhị 'cá lóc bay', làng bè nuôi cá thác lác và vườn cây ăn trái trĩu quả.",
    images: [
      { url: "https://images.unsplash.com/photo-1432405972618-c60b0225b8f9?w=1200&auto=format&fit=crop&q=80", caption: "Vườn cây ăn trái trĩu quả và dòng kênh rợp bóng dừa tại Cồn Sơn" }
    ],
    openingHours: "07:30 - 17:30",
    tags: ["cồn sơn", "cá lóc bay", "vườn trái cây", "miệt vườn", "sinh thái sông nước"],
    rating: 4.7,
    avgDuration: 180,
    features: { communityTourism: true, flyingFishShow: true, fruitOrchard: true }
  },
  {
    name: "Thiền Viện Trúc Lâm Phương Nam",
    category: "ATTRACTION",
    city: "Cần Thơ",
    address: "Xã Mỹ Khánh, Huyện Phong Điền, Cần Thơ",
    latitude: 9.9920,
    longitude: 105.7020,
    priceLevel: 1,
    avgPriceVnd: 0,
    description: "Ngôi thiền viện lớn nhất miền Tây Nam Bộ mang đậm kiến trúc Phật giáo thời Lý - Trần với toàn bộ khung cột làm từ gỗ lim quý hiếm, khuôn viên thanh tịnh rợp bóng cây xanh.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Không gian chánh điện uy nghiêm bằng gỗ lim tại Thiền Viện Phương Nam" }
    ],
    openingHours: "07:00 - 17:30",
    tags: ["thiền viện phương nam", "tâm linh", "lớn nhất miền tây", "thanh tịnh", "phong điền"],
    rating: 4.7,
    avgDuration: 75,
    features: { tranquilMonastery: true, ironwoodArchitecture: true, freeEntrance: true }
  },

  // RESTAURANT
  {
    name: "Nem Nướng Cái Răng Thanh Vân",
    category: "RESTAURANT",
    city: "Cần Thơ",
    address: "17 Đại lộ Hòa Bình, Phường Tân An, Ninh Kiều, Cần Thơ",
    latitude: 10.0340,
    longitude: 105.7810,
    priceLevel: 1,
    avgPriceVnd: 75000,
    description: "Món nem nướng thịt heo quết dẻo nướng trên than củi thơm lừng, cuốn bánh hỏi Phong Điền trắng muốt, dưa chua, chuối chát và chấm nước tương đậu gan xay béo bùi ngất ngây.",
    images: [
      { url: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=1200&auto=format&fit=crop&q=80", caption: "Mẹt nem nướng bánh hỏi rau sống chấm tương đậu béo ngậy" }
    ],
    openingHours: "07:00 - 22:00",
    tags: ["nem nướng thanh vân", "nem nướng cái răng", "bánh hỏi", "đặc sản cần thơ"],
    rating: 4.7,
    avgDuration: 45,
    features: { traditionalLocalFood: true, airConditioning: true }
  },
  {
    name: "Bánh Cống Cô Út Cần Thơ",
    category: "RESTAURANT",
    city: "Cần Thơ",
    address: "86/38 Lý Tự Trọng, Phường An Cư, Ninh Kiều, Cần Thơ",
    latitude: 10.0350,
    longitude: 105.7790,
    priceLevel: 1,
    avgPriceVnd: 45000,
    description: "Đặc sản bánh cống vàng ươm giòn rụm với nhân đậu xanh bùi béo, thịt băm ướp thơm lừng và con tôm sông tươi nguyên vỏ ngọt lịm, ăn cùng rổ rau rừng ngút ngàn.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Đĩa bánh cống chiên giòn rụm điểm tôm sông đỏ au bắt mắt" }
    ],
    openingHours: "09:00 - 21:00",
    tags: ["bánh cống cô út", "đặc sản miền tây", "bánh cống cần thơ", "giòn rụm"],
    rating: 4.6,
    avgDuration: 40,
    features: { authenticRecipe: true, hotCrispy: true }
  },
  {
    name: "Nhà Hàng Du Thuyền Cần Thơ",
    category: "RESTAURANT",
    city: "Cần Thơ",
    address: "Bến Ninh Kiều, Hai Bà Trưng, Phường Tân An, Cần Thơ",
    latitude: 10.0325,
    longitude: 105.7880,
    priceLevel: 2,
    avgPriceVnd: 250000,
    description: "Trải nghiệm dùng bữa tối trên du thuyền gỗ lướt nhẹ trên dòng sông Hậu lộng gió, ngắm cầu Cần Thơ rực rỡ ánh sáng và thưởng thức ca cổ đờn ca tài tử Nam Bộ ngọt ngào.",
    images: [
      { url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80", caption: "Bữa tối ấm cúng trên du thuyền lướt êm đềm trên sông Hậu" }
    ],
    openingHours: "18:00 - 21:30 (Thuyền rời bến 19:30)",
    tags: ["du thuyền cần thơ", "ăn tối sông hậu", "đờn ca tài tử", "ngắm cảnh đêm"],
    rating: 4.6,
    avgDuration: 90,
    features: { dinnerCruise: true, traditionalMusicPerformance: true, riverView: true }
  },

  // HOTEL
  {
    name: "Sheraton Can Tho Hotel",
    category: "HOTEL",
    city: "Cần Thơ",
    address: "209 Đường 30 Tháng 4, Phường Xuân Khánh, Ninh Kiều, Cần Thơ",
    latitude: 10.0270,
    longitude: 105.7720,
    priceLevel: 4,
    avgPriceVnd: 1900000,
    description: "Khách sạn 5 sao cao nhất khu vực Đồng bằng Sông Cửu Long với 30 tầng hiện đại, sở hữu hồ bơi ngoài trời nhìn toàn cảnh dòng sông Hậu và trung tâm mua sắm sầm uất ngay bên dưới.",
    images: [
      { url: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&auto=format&fit=crop&q=80", caption: "Khách sạn 5 sao Sheraton sừng sững bên bờ sông Tây Đô" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["sheraton cần thơ", "5 sao cao nhất", "view sông hậu", "hồ bơi ngoài trời"],
    rating: 4.9,
    features: { tallestTower: true, outdoorPool: true, luxurySpa: true, internationalDining: true }
  },
  {
    name: "Victoria Can Tho Resort",
    category: "HOTEL",
    city: "Cần Thơ",
    address: "Phường Cái Khế, Quận Ninh Kiều, Cần Thơ",
    latitude: 10.0460,
    longitude: 105.7890,
    priceLevel: 4,
    avgPriceVnd: 2400000,
    description: "Khu nghỉ dưỡng 4 sao phong cách Đông Dương thuộc địa Pháp sang trọng nép mình bên ngã ba sông Hậu, khuôn viên ngập tràn hoa lá nhiệt đới và bến tàu riêng sang trọng.",
    images: [
      { url: "https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&auto=format&fit=crop&q=80", caption: "Resort phong cách Đông Dương thuộc địa êm đềm ven sông" }
    ],
    openingHours: "Mở cả ngày",
    tags: ["victoria cần thơ", "phong cách đông dương", "ven sông hậu", "resort nhiệt đới"],
    rating: 4.8,
    features: { indochinaArchitecture: true, riversidePool: true, privateBoatDock: true }
  },

  // ACTIVITY
  {
    name: "Tour Thuyền Chợ Nổi Cái Răng Sáng Sớm",
    category: "ACTIVITY",
    city: "Cần Thơ",
    address: "Bến Ninh Kiều, Đường Hai Bà Trưng, Cần Thơ",
    latitude: 10.0335,
    longitude: 105.7875,
    priceLevel: 2,
    avgPriceVnd: 150000,
    description: "Ngồi thuyền máy xuất phát từ bến Ninh Kiều lúc 05:30 sáng đón bình minh rạng rỡ trên sông Hậu, hòa mình vào không khí họp chợ nổi Cái Răng sôi nổi và ăn tô hủ tiếu lắc bốc khói.",
    images: [
      { url: "https://images.unsplash.com/photo-1544644181-1484b3fdfc62?w=1200&auto=format&fit=crop&q=80", caption: "Thuyền lướt sóng đón bình minh rạng ngời trên sông Hậu" }
    ],
    openingHours: "05:00 - 08:30",
    tags: ["tour chợ nổi", "bình minh sông hậu", "hủ tiếu lắc", "bến ninh kiều"],
    rating: 4.8,
    avgDuration: 180,
    features: { sunriseBoatTrip: true, floatingBreakfast: true, localGuide: true }
  },
  {
    name: "Làm Hủ Tiếu & Bánh Dân Gian Cồn Sơn",
    category: "ACTIVITY",
    city: "Cần Thơ",
    address: "Bến đò Cô Bắc đi Cồn Sơn, Quận Bình Thủy, Cần Thơ",
    latitude: 10.0880,
    longitude: 105.7560,
    priceLevel: 2,
    avgPriceVnd: 200000,
    description: "Trải nghiệm tự tay tráng bánh hủ tiếu nhiều màu tự nhiên từ lá cẩm, quả gấc, xem màn cá lóc bay độc đáo và cùng các nghệ nhân làm các loại bánh dân gian Nam Bộ thơm béo.",
    images: [
      { url: "https://images.unsplash.com/photo-1528127269322-539801943592?w=1200&auto=format&fit=crop&q=80", caption: "Trải nghiệm làm bánh dân gian truyền thống cùng người dân Cồn Sơn" }
    ],
    openingHours: "08:00 - 16:30",
    tags: ["làm hủ tiếu", "bánh dân gian", "cồn sơn", "trải nghiệm miệt vườn"],
    rating: 4.8,
    avgDuration: 150,
    features: { handsOnCooking: true, folkCakes: true, ecoExperience: true }
  }
];
