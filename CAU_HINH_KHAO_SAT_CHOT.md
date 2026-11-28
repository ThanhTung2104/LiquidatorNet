# Cấu hình khảo sát LiquidatorNet — 29/11/2026

Mục đích: cấu hình chuẩn để ghép khảo sát Châu Anh vào backend Trang. Ngày 29/11/2026 đã đồng bộ code trên nhánh review-team-28-11: học xác suất mặc định tắt, phản ứng cố định 100 ms; độ trễ truyền theo seed giữ nguyên. 20 kiểm thử Python đạt, gồm tái lập seed và cấu hình chuẩn. Chưa chạy bộ số liệu cuối, chưa xác lập commit thực nghiệm cuối.

## Phạm vi

Python khảo sát 5 nguồn O/Dp/Cb/Cr/Fl và M0/M1/M2. Sepolia là demo nghiệp vụ O/Cb riêng được thầy chấp nhận. Không dùng kết quả Python làm receipt blockchain. Cầu nối local là thử nghiệm bổ sung, không thuộc bộ 180 lượt.

## Bộ khảo sát chuẩn

- n=30, hồ sơ X/Y/Z lặp cố định, không biến thiên vốn ±10%.
- X: ví 10000 USDC, gửi 5000 USDC, thế chấp riêng 2 WETH; Y: 1500/5000/15; Z: 500/1000/1.
- Khoản vay mục tiêu: 10 WETH, dư nợ 15000 USDC. Kỳ 24 giây; giá 1800/1700/1600 tại 0/8/16 giây.
- Điều kiện cơ sở: gas=2 USDC, Fl=30000 USDC; gas cao: 160/30000; flash hạn chế: 2/5000.
- Seed 1–20; mỗi điều kiện đủ 20 seed × 3 cơ chế = 60 lượt; tổng 180. Reset hoàn toàn từng lượt; cùng seed và hồ sơ cho ba cơ chế.
- Dp bằng tổng tiền gửi: 110000 USDC ở n=30; Cb/Cr mặc định 30000 USDC mỗi bể.
- Quan sát đồng thời, chu kỳ 1000 ms; đánh giá 100 ms cố định; giữ độ trễ truyền theo seed và lịch block mô phỏng 2000 ms theo backend. Ghi rõ thuật toán phân xử thứ tự hiện có khi công bố phiên bản. Không bốc thăm người thắng.
- Tắt học xác suất và nhiễu thời gian phản ứng trong bộ chuẩn theo phân công đã chốt. Xác suất EV cố định O/Fl=0,5; Dp/Cb/Cr=0,35. Đây là giả định quyết định, không phải xác suất dùng để chọn người thắng. Hai nâng cấp có thể khảo sát riêng sau.

## Luật tài chính

- O dùng vốn ví; Dp rút phần thiếu; Cb/Cr vay phần thiếu và ghép với vốn ví theo phân công mới. Không ghép nhiều khoản vay cho cùng lần thanh lý. Fl tài trợ toàn bộ q và phí 0,05%.
- Cb LTV=60%, lãi đơn 3,25%/năm; Cr hạn mức cá nhân 10000 USDC, lãi đơn 8%/năm. Theo dõi dư nợ từng nguồn, hoàn trả vào bể, thiếu tiền giữ nghĩa vụ nợ.
- EV tính lãi theo thời gian còn lại của kỳ; quyết toán theo thời gian vay đến trả. Trả lãi trước gốc, kết toán một lần; ghi nợ và giao dịch còn pending cuối kỳ.
- M0 không hỗ trợ (cap=0). M1/M2 cùng trần B=90 USDC/kỳ, không bắt buộc chi hết.
- M1 thưởng người thanh lý thành công min(0,005q, quỹ còn).
- Phí duy trì Cr c=20 USDC. M2 công bố h=min(10,90/N_A) trước đăng ký; N_A là số đủ điều kiện, không phải benefit>0 hay số đăng ký. N_A=0 thì chi 0; không đăng ký không nhận; không phân phối lại suất chưa nhận. Với 30 người đủ điều kiện h=3.
- Quyết định đăng ký theo ước lượng benefit>phí ròng, giữ cách ước lượng ba tình huống và seed nội bộ 10000–10002 hiện tại; ghi rõ đây là heuristic, không kết luận Nash. Seed nội bộ khác seed khảo sát 1–20.
- Gas là chi phí mô hình quy đổi USDC, tách khỏi số dư ETH thực. Gain là lợi ích rút gọn sau chi phí mô hình và nợ, chưa gồm lãi tiền gửi/chi phí cơ hội; không gọi lợi nhuận kinh tế đầy đủ.

## Kiểm chứng và chỉ tiêu

- Ca S0 riêng: n=3, giá cố định 1800; HF=0,96; q=7500; s=4,375 WETH; V≈7819,022084 USDC; HF sau=1,08. Không lấy tổng kỳ giá giảm để đối chiếu với riêng C01.
- CSV mỗi lượt gồm điều kiện, n, seed, cơ chế, gas, Fl, cap, N_A, đăng ký Cr, số người thực dùng Cr, thực chi, nợ xử lý, thời gian mất an toàn, gain, hoàn tác; có đơn vị và định nghĩa cột.
- Tổng hợp mean/SD/min/max và chênh lệch cùng seed. Nợ xử lý cao hơn/thời gian mất an toàn thấp hơn là các hướng đánh giá; chi phí cần xét cùng hiệu quả. Không chia thực chi bằng 0; công bố kết quả không cải thiện.
- Lưu commit nguồn sạch, cấu hình thực thi và hash dữ liệu. Không dùng cờ metadata không tác động vào code, không gắn commit cũ cho kết quả API mới.

## Còn phải làm trước khi chạy chính thức

1. Đã đồng bộ code và kiểm thử: học xác suất mặc định tắt, test nâng cấp bật riêng; phản ứng cố định, giữ tính tái lập seed.
2. Ghép chọn lọc Survey.jsx và script Châu Anh; lấy N_A từ eligible của backend; metadata phản ánh phiên bản và tham số thực.
3. Kiểm thử tài chính, live/khảo sát cùng cấu hình, reset và cùng seed; chốt commit rồi chạy mới 180 lượt. CSV cũ chỉ giữ tham khảo.
