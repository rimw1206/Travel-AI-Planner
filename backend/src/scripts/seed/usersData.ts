export interface SeedUser {
  email: string;
  name: string;
  role: "ADMIN" | "USER";
  passwordPlain: string;
}

export const SEED_USERS: SeedUser[] = [
  {
    email: "admin@travel.ai",
    name: "Quản trị viên Hệ thống",
    role: "ADMIN",
    passwordPlain: "Admin@12345",
  },
  {
    email: "demo@travel.ai",
    name: "Nguyễn Văn Du Khách",
    role: "USER",
    passwordPlain: "Demo@12345",
  },
  {
    email: "lan.nguyen@travel.ai",
    name: "Lan Nguyễn (Blogger Du Lịch)",
    role: "USER",
    passwordPlain: "Community@123",
  },
  {
    email: "minh.tran@travel.ai",
    name: "Minh Trần (Nhiếp Ảnh & Phượt)",
    role: "USER",
    passwordPlain: "Community@123",
  },
  {
    email: "thao.vy@travel.ai",
    name: "Thảo Vy (Food Reviewer)",
    role: "USER",
    passwordPlain: "Community@123",
  },
  {
    email: "hoang.nam@travel.ai",
    name: "Hoàng Nam (Di Sản & Văn Hóa)",
    role: "USER",
    passwordPlain: "Community@123",
  },
];
