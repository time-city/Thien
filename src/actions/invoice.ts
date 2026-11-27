"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { sendZaloAndLog } from "@/lib/zalo";

// ==========================================
// [MONTHLY BILLING] Tạo phiếu thu tháng mới
// Được gọi khi admin bấm nút "Tạo phiếu thu tháng X"
// ==========================================
export async function createMonthlyInvoices(month: number, year: number): Promise<{
  success: boolean;
  created: number;
  skipped: number;
  alreadyExists: boolean;
  error?: string;
}> {
  try {
    // Lấy tất cả enrollment ACTIVE kèm thông tin lớp
    const enrollments = await prisma.enrollment.findMany({
      where: { status: "ACTIVE" },
      include: { class: true, student: true }
    });

    let created = 0;
    let skipped = 0;

    const activeEnrollmentIds = enrollments.map((e) => e.id);
    
    const existingInvoices = await prisma.invoice.findMany({
      where: {
        enrollmentId: { in: activeEnrollmentIds },
        status: { in: ["PENDING", "PAID"] }
      }
    });

    const existingSet = new Set(
      existingInvoices
        .filter((inv) => {
          const det = inv.details as any;
          return det?.month === month && det?.year === year;
        })
        .map((inv) => inv.enrollmentId)
    );

    const newInvoicesData: any[] = [];
    const enrollmentsToUpdate: string[] = [];

    for (const enr of enrollments) {
      const enrMonth = enr.createdAt.getMonth() + 1;
      const enrYear = enr.createdAt.getFullYear();
      
      // Bỏ qua nếu tháng mục tiêu nhỏ hơn hoặc bằng tháng ghi danh (tháng đầu miễn phí)
      if (year < enrYear || (year === enrYear && month <= enrMonth)) {
        skipped++;
        continue;
      }

      if (existingSet.has(enr.id)) {
        skipped++;
        continue;
      }

      newInvoicesData.push({
        enrollmentId: enr.id,
        studentId: enr.studentId,
        expectedAmount: enr.class.pricePerSession,
        amountPaid: 0,
        status: "PENDING",
        transactionCode: `MONTHLY-${month}-${year}-${enr.id.slice(-6)}`,
        details: { month, year, billingType: "MONTHLY", className: enr.class.name }
      });
      enrollmentsToUpdate.push(enr.id);
    }

    if (newInvoicesData.length > 0) {
      await prisma.$transaction([
        prisma.invoice.createMany({ data: newInvoicesData }),
        prisma.enrollment.updateMany({
          where: { id: { in: enrollmentsToUpdate } },
          data: { feeStatus: "UNPAID" }
        })
      ]);
      created = newInvoicesData.length;
    }

    return { success: true, created, skipped, alreadyExists: created === 0 && skipped > 0 };
  } catch (error) {
    console.error("createMonthlyInvoices error:", error);
    return { success: false, created: 0, skipped: 0, alreadyExists: false, error: "Lỗi tạo phiếu thu tháng" };
  }
}

// ==========================================
// [MONTHLY BILLING] Thống kê điểm danh tháng trước
// Hiển thị ngay sau khi tạo phiếu thu tháng mới
// ==========================================
export async function getPreviousMonthAttendanceSummary(month: number, year: number): Promise<{
  studentName: string;
  className: string;
  attendedSessions: number;
  totalExpected: number;
  enrollmentId: string;
}[]> {
  // Tính tháng trước
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;

  const startDate = new Date(prevYear, prevMonth - 1, 1);
  const endDate = new Date(prevYear, prevMonth, 0, 23, 59, 59, 999);

  const enrollments = await prisma.enrollment.findMany({
    where: { status: "ACTIVE" },
    include: {
      class: true,
      student: true
    }
  });

  const result = [];
  for (const enr of enrollments) {
    const count = await prisma.attendanceLog.count({
      where: {
        studentId: enr.studentId,
        classSession: {
          classId: enr.classId,
          date: { gte: startDate, lte: endDate },
          isAttendanceSubmitted: true
        }
      }
    });

    result.push({
      studentName: enr.student.fullName,
      className: enr.class.name,
      attendedSessions: count,
      totalExpected: enr.class.sessionsPerPackage,
      enrollmentId: enr.id
    });
  }

  // Sắp xếp theo tên lớp, rồi tên học sinh
  result.sort((a, b) => {
    if (a.className !== b.className) return a.className.localeCompare(b.className);
    return a.studentName.localeCompare(b.studentName);
  });

  return result;
}

export async function getTotalDebt(studentId: string, month?: number, year?: number): Promise<number> {
  // Tự động sinh hóa đơn cho đúng tháng đang kiểm tra (hoặc tháng hiện tại nếu không truyền)
  await autoCreateInvoices(studentId, month, year);

  const invoices = await prisma.invoice.findMany({
    where: {
      studentId,
      status: "PENDING"
    }
  });

  const filteredInvoices = (month && year)
    ? invoices.filter(inv => {
        const details = inv.details as any;
        if (details?.billingType === "MONTHLY_TUITION") {
          return details.month === month && details.year === year;
        }
        if (details?.billingType === "MONTHLY") return false;
        return true;
      })
    : invoices;

  return filteredInvoices.reduce((sum, inv) => sum + (inv.expectedAmount - inv.amountPaid), 0);
}

// Hàm phụ trợ tự động lên hóa đơn cho các Enrollment đến hạn
export async function autoCreateInvoices(studentId: string, month?: number, year?: number) {
  const currentDate = new Date();
  const targetMonth = month || currentDate.getMonth() + 1;
  const targetYear = year || currentDate.getFullYear();

  // Lấy tất cả enrollment đang ACTIVE
  const enrollments = await prisma.enrollment.findMany({
    where: { 
      studentId, 
      status: "ACTIVE"
    },
    include: { class: true, student: true }
  });

  for (const enr of enrollments) {
    // Bỏ qua nếu tháng mục tiêu nằm trước tháng bắt đầu vào học
    const enrollStartDate = enr.startDate || enr.createdAt || enr.student.createdAt;
    const startYear = enrollStartDate.getFullYear();
    const startMonth = enrollStartDate.getMonth() + 1;
    if (targetYear < startYear || (targetYear === startYear && targetMonth < startMonth)) {
      continue;
    }

    // Tìm hóa đơn của tháng này (bất kể PENDING hay PAID)
    const existingInvoices = await prisma.invoice.findMany({
      where: {
        studentId,
        enrollmentId: enr.id
      }
    });

    let hasInvoiceThisMonth = existingInvoices.some(inv => {
      const details = inv.details as any;
      return details?.billingType === "MONTHLY_TUITION" && 
             details?.month === targetMonth && 
             details?.year === targetYear;
    });

    // MIGRATION / FALLBACK LOGIC
    if (!hasInvoiceThisMonth) {
      if (targetYear < 2026 || (targetYear === 2026 && targetMonth <= 7)) {
        hasInvoiceThisMonth = true;
      } else if (targetYear === 2026 && targetMonth === 8) {
        hasInvoiceThisMonth = enr.remainingSessions > 0;
      }
    }

    if (!hasInvoiceThisMonth) {
      // Học phí 1 tháng chính là trường pricePerSession
      const expectedAmount = enr.class.pricePerSession;
      
      await prisma.invoice.create({
        data: {
          studentId,
          enrollmentId: enr.id,
          expectedAmount,
          amountPaid: 0,
          status: "PENDING",
          transactionCode: `MONTH-${targetMonth}-${targetYear}-${enr.id.slice(-6)}`,
          details: { 
            billingType: "MONTHLY_TUITION", 
            className: enr.class.name,
            month: targetMonth,
            year: targetYear
          }
        }
      });
    }
  }
}

export async function processStudentPayment(
  studentId: string,
  amountPaid: number,
  paymentMethod: "CASH" | "BANK_TRANSFER",
  transactionRef?: string,
  month?: number,
  year?: number,
  skipZaloNotify?: boolean
): Promise<{ success: boolean; message?: string }> {
  try {
    if (amountPaid < 0) return { success: false, message: "Số tiền thanh toán không được âm" };

    // Chỉ sinh hóa đơn cho đúng tháng đang chọn (nếu có truyền month/year), tránh đẻ nhầm hóa đơn tháng mới khi thu bù tháng cũ
    await autoCreateInvoices(studentId, month, year);

    let sessionLines = "";

    await prisma.$transaction(async (tx) => {
      // 0. KHÓA ROW-LEVEL ĐỂ CHỐNG RACE CONDITION
      await tx.$executeRaw`SELECT id FROM "students" WHERE id = ${studentId}::uuid FOR UPDATE`;

      // 1. Lấy tất cả các hóa đơn PENDING của học sinh
      const rawPendingInvoices = await tx.invoice.findMany({
        where: {
          studentId,
          status: "PENDING"
        },
        orderBy: { createdAt: "asc" },
        include: {
          enrollment: {
            include: { class: true }
          }
        }
      });

      // Lọc bỏ hóa đơn chuẩn cũ trùng lặp (billingType === "MONTHLY") và lọc theo tháng nếu có chỉ định (month, year)
      const candidateInvoices = rawPendingInvoices.filter(inv => {
        const details = inv.details as any;
        if (details?.billingType === "MONTHLY") return false;
        if (month && year && details?.billingType === "MONTHLY_TUITION") {
          return details.month === month && details.year === year;
        }
        return true;
      });

      // Sắp xếp ưu tiên tháng/năm cũ trước -> tháng/năm mới sau
      candidateInvoices.sort((a, b) => {
        const da = (a.details as any) || {};
        const db = (b.details as any) || {};
        const ya = da.year ?? 0;
        const yb = db.year ?? 0;
        if (ya !== yb) return ya - yb;
        const ma = da.month ?? 0;
        const mb = db.month ?? 0;
        if (ma !== mb) return ma - mb;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });

      if (candidateInvoices.length === 0) {
         // Thanh toán khi không có nợ -> OVERPAID
         await tx.tuitionException.create({
           data: {
             studentId,
             amount: amountPaid,
             type: "OVERPAID",
             note: "Thanh toán dư (Không có môn nào cần gia hạn)"
           }
         });
         sessionLines += "• Nộp trước học phí (Đã lưu vào số dư)\n";
         return; // Kết thúc transaction sớm
      }

      // Gom nhóm hóa đơn theo từng kỳ (year-month) để không bao giờ gạch lấn sang tháng sau khi đã hết tiền
      const monthGroups: (typeof candidateInvoices)[] = [];
      const groupMap = new Map<string, typeof candidateInvoices>();
      for (const inv of candidateInvoices) {
        const d = (inv.details as any) || {};
        const key = (d.year && d.month) ? `${d.year}-${String(d.month).padStart(2, "0")}` : "OTHER";
        if (!groupMap.has(key)) {
          const arr: typeof candidateInvoices = [];
          groupMap.set(key, arr);
          monthGroups.push(arr);
        }
        groupMap.get(key)!.push(inv);
      }

      const tRef = transactionRef || `${paymentMethod}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      let itemIndex = 0;
      let settledClassNames: string[] = [];
      let totalSettledExpected = 0;
      let remainingCash = amountPaid;
      const touchedEnrollmentIds = new Set<string>();

      // 2. Phân bổ theo từng kỳ tháng (chỉ sang tháng tiếp theo nếu vẫn còn tiền dư > 0)
      for (let gIdx = 0; gIdx < monthGroups.length; gIdx++) {
        if (gIdx > 0 && remainingCash <= 0) {
          break; // Đã hết tiền sau khi thanh toán tháng cũ -> giữ nguyên PENDING cho tháng mới!
        }

        const group = monthGroups[gIdx];
        for (const invoice of group) {
          const needed = Math.max(0, invoice.expectedAmount - invoice.amountPaid);
          totalSettledExpected += needed;

          await tx.invoice.update({
            where: { id: invoice.id },
            data: {
              amountPaid: invoice.expectedAmount,
              status: "PAID",
              transactionCode: tRef
            }
          });

          if (invoice.enrollment) {
            const trEnrollment = invoice.enrollment;
            settledClassNames.push(trEnrollment.class.name);
            touchedEnrollmentIds.add(trEnrollment.id);

            const logAmount = Math.min(Math.max(0, remainingCash), needed);
            remainingCash -= logAmount;

            await tx.paymentHistory.create({
              data: {
                studentId,
                classId: trEnrollment.classId,
                amount: logAmount,
                paymentMethod,
                status: "SUCCESS",
                transactionCode: `${tRef}-${itemIndex++}`,
                voucherRef: trEnrollment.currentVoucher
              }
            });

            const invoiceDetails = invoice.details as any;
            const paidMonth = invoiceDetails?.month;
            const paidYear = invoiceDetails?.year;
            const monthLabel = (paidMonth && paidYear)
              ? `tháng ${paidMonth}/${paidYear}`
              : `tháng hiện tại`;

            sessionLines += `• ${trEnrollment.class.name}: Đã thanh toán học phí ${monthLabel}\n`;
          }
        }
      }

      // Cập nhật feeStatus cho từng enrollment dựa trên việc còn hóa đơn PENDING nào không
      for (const enrId of touchedEnrollmentIds) {
        const remainingPendingCount = await tx.invoice.count({
          where: { enrollmentId: enrId, status: "PENDING" }
        });
        await tx.enrollment.update({
          where: { id: enrId },
          data: { feeStatus: remainingPendingCount > 0 ? "UNPAID" : "PAID" }
        });
      }

      // Xử lý tiền dư (nếu còn sau khi đã thanh toán hết các kỳ nợ)
      if (remainingCash > 0) {
        await tx.tuitionException.create({
          data: {
            studentId,
            amount: remainingCash,
            type: "OVERPAID",
            note: `Thanh toán dư cho các môn: ${settledClassNames.join(", ")}`
          }
        });
      } 
      // Xử lý tiền thiếu (chỉ tính trên các kỳ thực sự được thanh toán trong giao dịch này)
      else if (amountPaid < totalSettledExpected) {
        await tx.tuitionException.create({
          data: {
            studentId,
            amount: totalSettledExpected - amountPaid,
            type: "UNDERPAID",
            note: `Thanh toán thiếu cho các môn: ${settledClassNames.join(", ")}`
          }
        });
      }
    });

    try {
      revalidatePath("/admin/tuition");
      revalidatePath("/admin/history/tuition");
    } catch {}

    // Gửi thông báo Zalo sau khi thanh toán hoàn tất (trừ khi có cờ skipZaloNotify)
    if (!skipZaloNotify) {
      try {
        const student = await prisma.student.findUnique({ where: { id: studentId } });
        if (student && student.phoneParent && sessionLines !== "") {
          const formatMoney = (m: number) => new Intl.NumberFormat('vi-VN').format(m) + 'đ';
          const methodVi = paymentMethod === "CASH" ? "Tiền mặt" : "Chuyển khoản";
          
          const today = new Date();
          const monthYear = `${today.getDate().toString().padStart(2, '0')}/${(today.getMonth() + 1).toString().padStart(2, '0')}/${today.getFullYear()}`;

          let msg = `***XÁC NHẬN THANH TOÁN HỌC PHÍ***\n`;
          msg += `Nông trại Khoa học tự nhiên đã nhận thanh toán học phí cho học sinh: ***${student.fullName}***\n`;
          msg += `Phiếu thu ***${monthYear}***\n`;
          msg += `Phương thức: ***${methodVi}***\n`;
          msg += `Số tiền nhận: ***${formatMoney(amountPaid)}***\n`;
          msg += `\n${sessionLines}\n`;
          msg += `_Kính báo./._\n`;
          msg += `_Học phí được tính cố định theo tháng._`;

          await sendZaloAndLog({
            phone: student.phoneParent,
            message: msg,
            messageType: "PAYMENT_CONFIRM",
            studentId,
          });
        }
      } catch (zaloErr) {
        console.error("Không thể gửi thông báo Zalo xác nhận thanh toán:", zaloErr);
      }
    }

    return { success: true };
  } catch (error) {
    console.error("Lỗi xác nhận thanh toán:", error);
    return { success: false, message: "Lỗi hệ thống khi thanh toán" };
  }
}

export async function checkInvoiceStatus(studentId: string) {
  const debt = await getTotalDebt(studentId);
  if (debt <= 0) return { status: "PAID", amountPaid: 0 };
  return { status: "UNDERPAID", amountPaid: 0 }; // Simplified
}

export async function applyDiscount(studentId: string, discount: number, month?: number, year?: number): Promise<{ success: boolean; message?: string }> {
  try {
    if (discount <= 0) return { success: false, message: "Khấu hao phải lớn hơn 0" };

    const rawPendingInvoices = await prisma.invoice.findMany({
      where: {
        studentId,
        status: "PENDING"
      },
      orderBy: { createdAt: "asc" }
    });

    const pendingInvoices = (month && year)
      ? rawPendingInvoices.filter(inv => {
          const details = inv.details as any;
          if (details?.billingType === "MONTHLY_TUITION") {
            return details.month === month && details.year === year;
          }
          if (details?.billingType === "MONTHLY") return false;
          return true;
        })
      : rawPendingInvoices;

    let remainingDiscount = discount;

    for (const inv of pendingInvoices) {
      if (remainingDiscount <= 0) break;

      const debtOfThisInvoice = inv.expectedAmount - inv.amountPaid;
      if (debtOfThisInvoice > 0) {
        const discountToApply = Math.min(remainingDiscount, debtOfThisInvoice);
        
        // Retrieve existing details if any
        let newDetails: any = { discount: discountToApply, originalExpected: inv.expectedAmount };
        if (inv.details && typeof inv.details === "object") {
          newDetails = { ...(inv.details as any), ...newDetails, accumulatedDiscount: ((inv.details as any).accumulatedDiscount || 0) + discountToApply };
        } else {
          newDetails.accumulatedDiscount = discountToApply;
        }

        await prisma.invoice.update({
          where: { id: inv.id },
          data: {
            expectedAmount: inv.expectedAmount - discountToApply,
            details: newDetails
          }
        });

        remainingDiscount -= discountToApply;
      }
    }

    revalidatePath("/admin/tuition");
    return { success: true };
  } catch (error) {
    console.error("Lỗi áp dụng khấu hao:", error);
    return { success: false, message: "Lỗi hệ thống khi áp dụng khấu hao" };
  }
}
