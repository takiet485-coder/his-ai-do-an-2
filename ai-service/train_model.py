"""
MedAI HIS — G3.2 (Nâng cấp v2.5): Huấn luyện & Tối ưu mô hình AI gợi ý mã ICD-10 (AI-02)
- Mở rộng dữ liệu lâm sàng tiếng Việt chuẩn hóa lên 25 nhóm bệnh ICD-10 phổ biến nhất phòng khám (300 mẫu)
- Kiến trúc: FeatureUnion(TF-IDF Word N-gram + Char N-gram) + LogisticRegression tối ưu C (5-Fold Stratified CV)
- Xuất trọng số thực tế: models/icd10_model.joblib và báo cáo chỉ số: models/metrics.json
"""

from __future__ import annotations

import json
import os
import time
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

ICD10_CATALOG = {
    # 11 nhóm bệnh cốt lõi ban đầu
    "J18.9": "Viêm phổi, không đặc hiệu",
    "J20.9": "Viêm phế quản cấp, không đặc hiệu",
    "J06.9": "Nhiễm khuẩn đường hô hấp trên cấp tính",
    "I10": "Tăng huyết áp vô căn (nguyên phát)",
    "I48": "Rung nhĩ và cuồng nhĩ",
    "E11": "Đái tháo đường không phụ thuộc insulin (Type 2)",
    "K21.9": "Bệnh trào ngược dạ dày - thực quản",
    "K29.7": "Viêm dạ dày không đặc hiệu",
    "N39.0": "Nhiễm khuẩn đường tiết niệu",
    "M54.5": "Đau vùng thắt lưng",
    "A97": "Sốt xuất huyết Dengue",
    # 14 nhóm bệnh phổ biến mở rộng phòng khám ngoại trú & cấp cứu
    "A09": "Tiêu chảy và viêm dạ dày - ruột nghi do nhiễm trùng",
    "J02.9": "Viêm họng cấp, không đặc hiệu",
    "J01.9": "Viêm xoang cấp, không đặc hiệu",
    "J11": "Cúm do virus không định danh",
    "J45": "Hen phế quản",
    "I20.9": "Cơn đau thắt ngực, không đặc hiệu",
    "E78.5": "Rối loạn chuyển hóa lipoprotein (Mỡ máu cao)",
    "M10": "Bệnh Gút (Gout)",
    "N20.0": "Sỏi thận",
    "R51": "Đau đầu / Rối loạn tiền đình",
    "L23.9": "Viêm da tiếp xúc dị ứng / Mày đay",
    "H10.9": "Viêm kết mạc (Đau mắt đỏ)",
    "D64.9": "Thiếu máu, không đặc hiệu",
    "K35.8": "Viêm ruột thừa cấp",
}

# Tập mẫu lâm sàng tiếng Việt đa dạng (triệu chứng + khám thực thể + CLS + ngôn ngữ đời thường) cho 25 mã ICD-10
RAW_SAMPLES: dict[str, list[str]] = {
    "J18.9": [
        "Sốt cao 38.6 độ C liên tục 3 ngày, ho khạc đờm vàng đục, đau tức ngực phải khi hít sâu, ran ẩm ran nổ đáy phổi phải, X-quang mờ đáy phổi, WBC 14.2 G/L, CRP 68 mg/L",
        "Ho khạc đờm vàng đặc, sốt cao rét run 3 ngày, khó thở nhẹ khi gắng sức, nghe phổi có ran nổ đáy phải, X-quang ngực đám mờ nhu mô phổi, CRP tăng cao",
        "Bệnh nhân sốt 39 độ, rét run, ho có đờm xanh vàng, đau ngực kiểu màng phổi, SpO2 93%, bạch cầu tăng 15 G/L, hình ảnh đông đặc thùy dưới phổi phải",
        "Viêm phổi cộng đồng, sốt cao kéo dài, ho đờm mủ, thở nhanh 24 lần/phút, ran ẩm nhỏ hạt hai đáy phổi, X-quang mờ không đồng nhất",
        "Sốt nóng lạnh, ho khạc đờm đặc màu vàng, đau tức ngực khi ho, nghe phổi rì rào phế nang giảm đáy phải, CRP 54 mg/L, bạch cầu đa nhân trung tính tăng",
        "Khó thở, sốt cao 38.9 độ, ho nhiều đờm đặc, SpO2 94%, phim X-quang ngực thẳng có đám mờ thâm nhiễm đáy phổi trái, bạch cầu 13.8 G/L",
        "Người cao tuổi sốt cao, lừ đừ, ho khạc đờm vàng, ran nổ đáy phổi, CRP tăng mạnh 72 mg/L, nghi ngờ viêm phổi",
        "Đau tức ngực phải, sốt 38.7 độ 4 ngày, ho đờm đặc, nghe phổi ran ẩm đáy phải, X-quang có tổn thương mờ phế nang",
        "Sốt cao liên tục, ho có đờm vàng đục, thở gắng sức, nhịp thở 22 lần/phút, SpO2 giảm 94%, bạch cầu và CRP đều tăng cao",
        "Ho đờm vàng 5 ngày không giảm, sốt 38.5 độ, mệt mỏi, ran nổ phổi phải, X-quang thâm nhiễm phổi",
        "Bệnh nhân sốt rét run, ho đờm đặc kèm đau ngực phải, bạch cầu máu 14.5 G/L, CRP 60 mg/L, mờ góc sườn hoành và đáy phổi",
        "Sốt cao, ho khạc đờm xanh, khó thở nhẹ, nghe phổi có ran ẩm ran nổ khu trú đáy phổi, X-quang đám mờ phổi",
    ],
    "J20.9": [
        "Ho có đờm kéo dài 1 tuần, sốt nhẹ 37.6 độ, tức ngực nhẹ, nghe phổi có ran rít ran ngáy rải rác, X-quang phổi không có đám mờ nhu mô",
        "Ho từng cơn có đờm trắng trong, khò khè về đêm, rát sau xương ức khi ho, không sốt cao, X-quang ngực bình thường",
        "Ho khan chuyển sang ho có đờm nhầy 5 ngày, khò khè nhẹ, phổi có ran ngáy hai bên, bạch cầu bình thường",
        "Viêm phế quản cấp, ho nhiều về đêm và sáng sớm, đờm trắng đục, tức nhẹ ngực, không khó thở nhiều, SpO2 98%",
        "Ho dai dẳng 10 ngày kèm khò khè, ran rít phế quản, sốt nhẹ 37.5 độ, phim X-quang phổi sáng đều không tổn thương nhu mô",
        "Khò khè kéo dài, ho có đờm nhầy, cảm giác nặng ngực khi ho, nhịp thở 18 lần/phút, CRP bình thường",
        "Ho đờm trắng nhiều vào buổi sáng, rát họng nhẹ, nghe phổi có vài ran ngáy vùng phế quản lớn, không đông đặc phổi",
        "Ho cơn kéo dài sau cảm cúm, khạc đờm nhầy trắng, khò khè nhẹ ban đêm, X-quang tim phổi thẳng bình thường",
        "Ho khan kéo dài 2 tuần, khò khè về đêm, tức ngực nhẹ khi ho nhiều, không sốt cao, SpO2 97%",
        "Tức ngực nhẹ kèm ho đờm trong, nghe phổi ran rít rải rác hai phế trường, không có ran nổ khu trú",
        "Ho nhiều kèm khò khè phế quản, đờm trắng loãng, sốt nhẹ thoáng qua, X-quang phổi không thấy đám mờ",
        "Ho từng tràng kéo dài, khò khè khi thở ra, đờm nhầy, tổng trạng tốt, không suy hô hấp",
    ],
    "J06.9": [
        "Sốt nhẹ 37.8 độ, đau rát họng, nuốt vướng, ho khan, nghẹt mũi, chảy nước mũi trong 2 ngày nay",
        "Đau họng, khàn tiếng, hắt hơi sổ mũi nhiều, ho khan nhẹ, khám họng đỏ sung huyết, phổi trong không ran",
        "Nhiễm khuẩn đường hô hấp trên cấp, nghẹt hai bên mũi, chảy dịch mũi, đau rát vùng hầu họng, sốt nhẹ về chiều",
        "Ho khan 3 ngày, đau rát họng, chảy nước mũi trong, mệt mỏi nhẹ, nghe phổi rì rào phế nang êm dịu",
        "Ngứa họng, ho khan từng tiếng, sổ mũi, hắt hơi liên tục, nhiệt độ 37.5 độ, họng đỏ nhẹ, không khó thở",
        "Cảm cúm thông thường, đau đầu nhẹ, nghẹt mũi, đau rát họng khi nuốt, ho khan không đờm, phổi sạch",
        "Sốt nhẹ 37.7 độ, chảy nước mũi, rát họng, khàn giọng, ho khan, không đau ngực, SpO2 99%",
        "Đau họng cấp 2 ngày, sổ mũi trong, nghẹt mũi về đêm, ho khan nhẹ, khám phổi hoàn toàn bình thường",
        "Viêm mũi họng cấp, hắt hơi chảy mũi, đau rát họng, ho ít không đờm, không có ran phổi",
        "Sốt nhẹ về chiều, đau rát cổ họng, nghẹt mũi, ho khan 3 ngày, chưa tự dùng kháng sinh",
        "Rát họng, nuốt đau nhẹ, sổ mũi, ho khan, mạch 84, HA 120/78, nhiệt độ 37.9 độ, phổi không ran",
        "Hắt hơi, chảy nước mũi, đau họng, ho khan nhẹ, toàn trạng tỉnh táo, không khó thở",
    ],
    "I10": [
        "Đau đầu vùng chẩm, chóng mặt, hoa mắt, huyết áp tăng cao 165/95 mmHg, tiền sử tăng huyết áp nhiều năm",
        "Bệnh nhân đau đầu âm ỉ vùng sau gáy, chóng mặt nhẹ, huyết áp đo được 158/96 mmHg, tự ngưng thuốc huyết áp 3 ngày",
        "Huyết áp cao 160/100 mmHg, nặng đầu, đỏ bừng mặt, ù tai nhẹ, tiền sử tăng huyết áp vô căn độ 2",
        "Tái khám tăng huyết áp nguyên phát, huyết áp sáng nay 155/95 mmHg, đau đầu vùng chẩm, không đau ngực",
        "Chóng mặt khi thay đổi tư thế, căng tức vùng chẩm, huyết áp 170/100 mmHg, nhịp tim đều 82 lần/phút",
        "Đo huyết áp tại nhà nhiều lần trên 150/90 mmHg, đau đầu nhẹ, mệt mỏi, chưa kiểm soát tốt huyết áp",
        "Tăng huyết áp độ 2, huyết áp hiện tại 162/94 mmHg, chóng mặt, hồi hộp nhẹ, đang dùng Amlodipine 5mg",
        "Đau đầu sau gáy buổi sáng, choáng váng, huyết áp 156/92 mmHg, không yếu liệt chi, không sốt",
        "Khám định kỳ bệnh tăng huyết áp, huyết áp 150/95 mmHg, đau đầu vùng chẩm, cần chỉnh liều thuốc hạ áp",
        "Cơn tăng huyết áp 168/98 mmHg, nhức đầu, chóng mặt, tim đều, phổi trong, không có dấu thần kinh khu trú",
        "Huyết áp tăng cao 160/92 mmHg kèm nặng vùng gáy, hoa mắt nhẹ, tiền sử tăng huyết áp 5 năm",
        "Bệnh nhân quên uống thuốc huyết áp, nhập khám vì chóng mặt, đau đầu, huyết áp 155/95 mmHg",
    ],
    "I48": [
        "Hồi hộp đánh trống ngực, tim đập nhanh không đều 118 chu kỳ/phút, khó thở nhẹ, ECG mất sóng P thay bằng sóng f lăn tăn, rung nhĩ",
        "Bệnh nhân có tiền sử rung nhĩ mạn tính đang dùng Warfarin 5mg, mạch không đều 96 lần/phút, INR 2.6, đánh trống ngực",
        "Cảm giác tim đập loạn nhịp, hụt hơi, mệt mỏi, nghe tim nhịp loạn nhịp hoàn toàn, điện tâm đồ hình ảnh rung nhĩ đáp ứng thất nhanh",
        "Rung nhĩ và cuồng nhĩ, đánh trống ngực từng cơn, mạch quay bắt không đều 110 lần/phút, không đau ngực kiểu mạch vành",
        "Tim đập nhanh loạn nhịp, hồi hộp nhiều, choáng váng nhẹ, ECG xác nhận rung nhĩ, chỉ số đông máu INR 2.4",
        "Tái khám rung nhĩ mạn tính, theo dõi liều thuốc chống đông Warfarin và chỉ số INR, tim nhịp không đều ~94 chu kỳ/phút",
        "Loạn nhịp hoàn toàn khi nghe tim, bệnh nhân than phiền hồi hộp trống ngực, mệt khi gắng sức, điện tim rung nhĩ",
        "Cơn cuồng nhĩ rung nhĩ kịch phát, nhịp tim dao động 105-125 lần/phút không đều, không sốt, SpO2 97%",
        "Tiền sử rung nhĩ đang uống thuốc chống đông Coumadin, kiểm tra nhịp tim không đều, xét nghiệm INR định kỳ",
        "Đánh trống ngực, cảm giác tim bỏ nhịp, mạch không đều 102 lần/phút, ECG mất sóng P, chẩn đoán rung nhĩ",
        "Rung nhĩ kiểm soát tần số, nhịp tim không đều 88 lần/phút, đang duy trì thuốc chống đông phòng ngừa huyết khối",
        "Hồi hộp trống ngực kéo dài 2 giờ, nhịp tim nhanh không đều, điện tâm đồ biểu hiện rung nhĩ",
    ],
    "E11": [
        "Khát nước nhiều, uống nhiều, tiểu nhiều về đêm, sụt cân nhẹ, đường huyết đói 9.4 mmol/L, HbA1c 8.1%",
        "Tái khám định kỳ đái tháo đường type 2, đường máu lúc đói 8.8 mmol/L, HbA1c 7.8%, đang dùng Metformin 500mg",
        "Mệt mỏi, hay khát nước, tiểu đêm 4 lần, tê bì nhẹ đầu ngón chân, glucose máu tăng 10.2 mmol/L",
        "Đái tháo đường không phụ thuộc insulin, kiểm tra đường huyết định kỳ 9.1 mmol/L, HbA1c 7.9%, cần tư vấn ăn kiêng",
        "Ăn nhiều nhưng sụt 3kg trong 2 tháng, khát nước liên tục, tiểu nhiều, xét nghiệm glucose đói 11.5 mmol/L, HbA1c 8.6%",
        "Bệnh nhân đái tháo đường tuýp 2 đang điều trị Metformin, đường huyết sau ăn 12.4 mmol/L, hơi mệt mỏi",
        "Tiểu đêm nhiều, khô miệng khát nước, mờ mắt nhẹ, xét nghiệm đường huyết 9.8 mmol/L, HbA1c tăng 8.3%",
        "Khám theo dõi bệnh tiểu đường type 2, glucose máu đói 7.9 mmol/L, HbA1c 7.4%, tiếp tục đơn thuốc hạ đường huyết",
        "Khát nước, tiểu nhiều, mệt mỏi kéo dài, đường huyết mao mạch 10.6 mmol/L, tiền sử đái tháo đường type 2",
        "Xét nghiệm định kỳ phát hiện đường huyết đói cao 8.9 mmol/L, HbA1c 7.7%, thừa cân, chẩn đoán đái tháo đường type 2",
        "Tê bì bàn chân nhẹ, khát nước nhiều, đường máu 9.6 mmol/L, HbA1c 8.0%, bệnh nền đái tháo đường không phụ thuộc insulin",
        "Đường huyết tăng cao 10.1 mmol/L, tiểu nhiều lần ban đêm, khô cổ khát nước, đang điều trị tiểu đường type 2",
    ],
    "K21.9": [
        "Ợ chua, ợ nóng rát sau xương ức, đau tức thượng vị tăng khi nằm ngay sau ăn, cảm giác trào ngược dịch axit lên cổ họng",
        "Nóng rát vùng ngực sau xương ức, ợ hơi ợ chua nhiều sau bữa ăn tối, ho khan nhẹ về đêm, nghi trào ngược dạ dày thực quản",
        "Cảm giác nghẹn cổ họng, ợ chua liên tục, nóng rát thực quản khi ăn đồ cay béo, nội soi viêm trợt thực quản độ A",
        "Bệnh trào ngược dạ dày thực quản GERD, ợ nóng sau xương ức, đắng miệng buổi sáng, đầy tức bụng sau ăn",
        "Trào ngược axit dạ dày lên họng gây rát cổ, ợ chua, nóng rát thượng vị lan lên ngực, nặng hơn khi nằm ngửa",
        "Ợ hơi, ợ chua, cảm giác nóng bỏng sau xương ức sau ăn no, không sốt, điện tim bình thường",
        "Nóng rát vùng thực quản, ợ dịch chua lên miệng, buồn nôn nhẹ buổi sáng, đau thượng vị nhẹ",
        "Đắng miệng, ợ chua nhiều, nóng rát sau xương ức về đêm làm khó ngủ, tiền sử trào ngược dạ dày thực quản",
        "Sau ăn hay bị ợ nóng, trào ngược thức ăn nhẹ, vướng họng, đau tức nhẹ sau xương ức",
        "Ợ chua thường xuyên, nóng rát cổ họng và sau xương ức, cải thiện khi uống thuốc trung hòa axit",
        "Triệu chứng trào ngược rõ khi cúi người hoặc nằm thấp, ợ nóng, ợ chua, đau nhẹ vùng thượng vị",
        "Nóng rát sau xương ức kéo dài 2 tuần kèm ợ hơi ợ chua, tim phổi bình thường, hướng tới trào ngược dạ dày thực quản",
    ],
    "K29.7": [
        "Đau âm ỉ vùng thượng vị sau ăn, đầy bụng, chậm tiêu, buồn nôn nhẹ, ăn kém ngon, ấn đau nhẹ thượng vị",
        "Đau tức vùng trên rốn khi đói hoặc sau ăn, chướng bụng, đầy hơi, buồn nôn, tiền sử viêm dạ dày",
        "Đau quặn âm ỉ thượng vị 4 ngày nay, hay đầy bụng khó tiêu, chán ăn, không sốt, không đi cầu phân đen",
        "Viêm dạ dày không đặc hiệu, đau vùng thượng vị, buồn nôn, đầy tức bụng, có tiền sử dùng thuốc giảm đau NSAID",
        "Đau rát nhẹ thượng vị, ăn nhanh no, đầy hơi, buồn nôn sau ăn, ấn vùng thượng vị tức nhẹ, bụng mềm",
        "Đau vùng bao tử âm ỉ liên tục, khó tiêu, chướng bụng, không ợ nóng sau xương ức, không sốt",
        "Khám vì đau thượng vị kéo dài 1 tuần, đầy bụng, buồn nôn, nội soi niêm mạc hang vị xung huyết",
        "Cảm giác cồn cào đau âm ỉ vùng thượng vị khi đói, đầy bụng chậm tiêu, ăn uống kém",
        "Đau tức vùng thượng vị, chướng hơi, buồn nôn nhẹ, không có phản ứng thành bụng, nghi viêm dạ dày",
        "Đau bao tử sau khi ăn đồ chua cay, đầy bụng khó tiêu, buồn nôn, ấn đau nhẹ vùng trên rốn",
        "Viêm niêm mạc dạ dày, đau âm ỉ thượng vị, buồn nôn, đầy hơi, không nôn ra máu",
        "Đau vùng thượng vị âm ỉ, ăn không tiêu, chướng bụng, mệt nhẹ, tiền sử đau dạ dày tái phát",
    ],
    "N39.0": [
        "Tiểu buốt, tiểu rắt nhiều lần trong ngày, nước tiểu đục, đau tức nhẹ vùng hạ vị, tổng phân tích nước tiểu có bạch cầu niệu và nitrite dương tính",
        "Đau rát khi đi tiểu, tiểu lắt nhắt, cảm giác tiểu không hết bãi, nước tiểu mùi khai nặng, đau âm ỉ bụng dưới",
        "Nhiễm khuẩn đường tiết niệu, tiểu buốt rát 3 ngày nay, nước tiểu đục, sốt nhẹ 37.8 độ, bạch cầu niệu 3+",
        "Đi tiểu nhiều lần nhưng lượng ít, buốt cuối bãi, tức vùng bàng quang hạ vị, xét nghiệm nước tiểu có bạch cầu và hồng cầu vi thể",
        "Tiểu gắt tiểu buốt, đau tức vùng bụng dưới trên xương mu, nước tiểu vàng đục, nitrite nước tiểu dương tính",
        "Nóng rát niệu đạo khi đi tiểu, tiểu lắt nhắt liên tục, đau nhẹ hạ vị, tổng phân tích nước tiểu nhiễm trùng",
        "Viêm đường tiết niệu dưới, tiểu buốt rát, tiểu gấp, nước tiểu đục có cặn, bạch cầu niệu tăng cao",
        "Đau tức hạ vị kèm tiểu buốt tiểu rắt 2 ngày, tiểu đêm nhiều, xét nghiệm nước tiểu bạch cầu 500/uL",
        "Đi tiểu đau rát, nước tiểu đục, cảm giác nặng vùng hạ vị, không đau hông lưng dữ dội, nitrite (+)",
        "Tiểu buốt, tiểu nhiều lần, nước tiểu sẫm màu đục, xét nghiệm nước tiểu có nhiều bạch cầu và vi khuẩn",
        "Rát buốt khi tiểu tiện, tiểu lắt nhắt, đau tức vùng bàng quang, nghi nhiễm khuẩn tiết niệu",
        "Tiểu rắt, tiểu buốt 4 ngày, nước tiểu đục, bạch cầu niệu dương tính mạnh, cần dùng kháng sinh đường tiểu",
    ],
    "M54.5": [
        "Đau vùng cột sống thắt lưng âm ỉ 5 ngày, đau tăng khi cúi gập người hoặc bê vác vật nặng, co cứng cơ cạnh sống thắt lưng",
        "Đau thắt lưng cấp sau khi khiêng đồ nặng, hạn chế vận động cúi ngửa, không sốt, không tê yếu hai chân",
        "Đau mỏi vùng lưng dưới kéo dài khi ngồi làm việc lâu, ấn đau điểm cạnh cột sống L4-L5, giảm đau khi nằm nghỉ",
        "Đau cột sống thắt lưng, căng cứng cơ lưng buổi sáng, đau tăng khi xoay trở người hoặc đứng lâu",
        "Bệnh nhân đau vùng thắt lưng, cúi người khó khăn, nghiệm pháp Lasègue âm tính, không rối loạn cơ tròn",
        "Đau thắt lưng cơ học sau lao động nặng, đau khu trú vùng lưng dưới, ấn co cứng khối cơ cạnh sống",
        "Đau nhức vùng thắt lưng 1 tuần, tăng khi mang vác hoặc đi lại nhiều, giảm khi chườm ấm nghỉ ngơi",
        "Đau mỏi lưng dưới, hạn chế tầm vận động cột sống thắt lưng, X-quang thoái hóa nhẹ đốt sống thắt lưng",
        "Đau cấp tính vùng cột sống thắt lưng sau cúi nhặt đồ, đi lại khom lưng, không có dấu chèn ép rễ nặng",
        "Đau âm ỉ thắt lưng kéo dài, cứng lưng buổi sáng, đau tăng khi thay đổi tư thế từ ngồi sang đứng",
        "Đau vùng thắt lưng hai bên cột sống, co thắt cơ lưng, không tiểu buốt, không sốt",
        "Đau thắt lưng cơ học, đau tăng khi cúi gập và bê vật nặng, vận động chi dưới bình thường",
    ],
    "A97": [
        "Sốt cao đột ngột 39.5 độ C 3 ngày, đau đầu dữ dội vùng trán và sau hốc mắt, đau mỏi cơ khớp toàn thân, nổi chấm xuất huyết dưới da, tiểu cầu giảm 85 G/L, NS1 dương tính",
        "Sốt cao liên tục khó hạ, đau nhức hai hốc mắt, đau mỏi người, buồn nôn, xét nghiệm công thức máu tiểu cầu giảm thấp 92 G/L, Hct tăng nhẹ",
        "Sốt xuất huyết Dengue, sốt 39.2 độ ngày thứ 4, chấm xuất huyết rải rác cẳng tay, chảy máu chân răng nhẹ, test nhanh Dengue NS1 (+)",
        "Sốt cao đột ngột kèm đau nhức cơ khớp, đau sau nhãn cầu, chán ăn, tiểu cầu giảm 78 G/L, bạch cầu giảm 3.1 G/L",
        "Sốt cao 39 độ 3 ngày không kèm ho sổ mũi, đau mỏi toàn thân, đau sau hốc mắt, dấu hiệu dây thắt dương tính, tiểu cầu giảm",
        "Nổi ban đỏ và chấm xuất huyết dưới da vùng chân tay, sốt cao 39.4 độ, đau đầu, xét nghiệm tiểu cầu hạ còn 70 G/L",
        "Sốt cao đột ngột, mệt lả, đau sau hai hốc mắt, đau nhức xương khớp, test Dengue NS1 dương tính",
        "Theo dõi sốt xuất huyết ngày 3, sốt 39 độ, da xung huyết, chấm xuất huyết cẳng chân, tiểu cầu giảm 98 G/L, Hct 45%",
        "Sốt cao liên tục 4 ngày, đau đầu, đau sau nhãn cầu, buồn nôn, xét nghiệm tiểu cầu tụt xuống 65 G/L",
        "Sốt cao 39.3 độ, đau mỏi cơ khớp dữ dội, không có triệu chứng hô hấp, nổi chấm xuất huyết dưới da, nghi sốt xuất huyết Dengue",
        "Sốt cao đột ngột, đau sau hốc mắt, chảy máu cam nhẹ, công thức máu bạch cầu giảm và tiểu cầu giảm 82 G/L",
        "Bệnh nhân sốt cao ngày 4, đau mỏi toàn thân, đau tức nhẹ hạ sườn phải, tiểu cầu giảm nhanh, test NS1 dương tính",
    ],
    "A09": [
        "Tiêu chảy cấp, đi ngoài phân lỏng toàn nước 6 lần trong ngày, đau bụng quặn từng cơn quanh rốn, buồn nôn, mất nước nhẹ",
        "Bệnh nhân ỉa chảy liên tục từ tối qua sau ăn hải sản, đau quặn bụng, sôi bụng, nôn ói 2 lần, mệt mỏi khát nước",
        "Đi cầu phân lỏng nhiều lần, đau bụng âm ỉ và quặn từng cơn, sốt nhẹ 37.8 độ, nghi ngộ độc thực phẩm viêm ruột cấp",
        "Ỉa chảy, tiêu chảy phân lỏng mùi hôi, đầy hơi sôi bụng, chán ăn, môi khô nhẹ, không đi cầu ra máu",
        "Viêm dạ dày ruột cấp, đi ngoài phân lỏng tóe nước 8 lần/ngày, đau bụng vùng quanh rốn, buồn nôn và nôn",
        "Tiêu chảy kéo dài 2 ngày, đi cầu lỏng nhiều lần sau ăn đồ lạ, đau bụng quặn, mệt lả cần bù nước điện giải Oresol",
        "Bệnh nhân than phiền ỉa chảy nhiều lần trong sáng nay, sôi bụng, buồn nôn nhẹ, bụng mềm ấn tức quanh rốn",
        "Rối loạn tiêu hóa cấp, tiêu chảy phân nước, đau bụng từng cơn, cảm giác buồn nôn, không có phản ứng thành bụng",
        "Đi ngoài phân lỏng sệt 5-6 lần/ngày kèm đau quặn bụng, hơi sốt nhẹ, bạch cầu tăng nhẹ, theo dõi nhiễm trùng đường ruột",
        "Ngộ độc thức ăn gây nôn ói và tiêu chảy liên tục, ỉa chảy phân lỏng, khát nước, mạch nhanh nhẹ",
        "Tiêu chảy cấp do nhiễm khuẩn tiêu hóa, đi cầu lỏng 7 lần, đau bụng quanh rốn, mệt mỏi háo nước",
        "Đau bụng sôi ruột kèm ỉa chảy phân lỏng từ sáng, buồn nôn, chán ăn, không đau khu trú hố chậu phải",
    ],
    "J02.9": [
        "Đau rát họng dữ dội, nuốt đau nuốt vướng khi ăn uống, khám niêm mạc họng đỏ rực, hai amidan sưng to xung huyết",
        "Viêm họng cấp, đau cổ họng nhiều, khàn giọng, sốt 38.2 độ, hạch góc hàm hơi sưng ấn đau nhẹ, phổi trong",
        "Nuốt nước bọt cũng đau rát họng, khô họng, ho ít, khám thành sau họng đỏ có vài chấm giả mạc trắng nhẹ",
        "Đau họng cấp tính 2 ngày nay sau uống nước đá, rát cổ họng, nói khàn tiếng, sốt nhẹ 37.9 độ, không sổ mũi nhiều",
        "Amidan hai bên sưng đỏ, đau họng lan nhẹ lên tai khi nuốt, cảm giác vướng đờm ở cổ họng, mệt mỏi",
        "Viêm họng hạt cấp, rát bỏng cổ họng, nuốt khó, ho húng hắng, khám họng sung huyết rõ, tim phổi bình thường",
        "Sốt 38.1 độ kèm đau họng nhiều, nuốt đau rát, hạch cổ nhỏ di động, không khó thở, SpO2 99%",
        "Đau cổ họng liên tục, rát họng khi nói chuyện, khàn tiếng nhẹ, thành sau họng đỏ rực, nghi viêm họng cấp",
        "Nuốt đau, khô rát vùng hầu họng, hơi thở hôi nhẹ, amidan sưng nhẹ không có áp xe, phổi không ran",
        "Viêm họng cấp không đặc hiệu, đau rát cổ họng 3 ngày, nuốt vướng, sốt nhẹ về chiều, ăn uống khó",
        "Cổ họng đau rát nhiều vào sáng sớm, nuốt đau, khàn giọng, khám niêm mạc hầu họng đỏ xung huyết",
        "Đau họng dữ dội kèm sốt 38 độ, hai amidan đỏ sưng, không chảy mũi, không đau tức ngực",
    ],
    "J01.9": [
        "Đau nhức vùng trán và hai bên gò má, cúi đầu xuống thấy nặng mặt đau tăng, nghẹt mũi đặc, chảy dịch mũi vàng xanh",
        "Viêm xoang cấp, nhức đầu vùng trán giữa hai lông mày, chảy dịch mũi sau xuống họng, giảm khứu giác",
        "Nghẹt mũi kéo dài 1 tuần kèm nước mũi đặc màu xanh vàng, ấn đau vùng xoang hàm và xoang trán hai bên",
        "Đau tức vùng hốc mắt và má, nặng đầu khi cúi người, dịch mũi đặc quánh mùi hôi, nội soi mũi khe giữa có mủ",
        "Nhức vùng gò má và hàm trên, nghẹt mũi hai bên, khịt khạc đờm dịch từ mũi xuống họng, tiền sử viêm xoang",
        "Viêm xoang hàm cấp, đau nhức mặt một bên, sổ mũi đặc vàng, sốt nhẹ 37.8 độ, ấn điểm xoang trán đau rõ",
        "Cảm giác căng tức nặng vùng mặt và gốc mũi, ngạt mũi nhiều về đêm, giảm ngửi mùi, chụp CT mờ xoang hàm",
        "Đau nhức đầu vùng trán thái dương kèm chảy nước mũi đặc đục, dịch chảy xuống thành sau họng gây ho nhẹ",
        "Viêm đa xoang cấp, ngạt mũi hoàn toàn, đau nhức quanh ổ mắt và gò má, xì mũi ra dịch nhầy đặc xanh",
        "Ấn đau vùng xoang sàng và xoang trán, nhức đầu tăng khi cúi đầu, nghẹt mũi, dịch mũi đặc kéo dài 6 ngày",
        "Chảy dịch mũi vàng đặc, đau tức hai bên cánh mũi và trán, hơi thở hôi, nội soi niêm mạc cuốn mũi phù nề",
        "Đau nhức vùng xoang mặt, nặng đầu, nghẹt mũi khứu giác kém, chảy mũi đặc đục, không có ran phổi",
    ],
    "J11": [
        "Cảm cúm, sốt cao 38.8 độ kèm ớn lạnh rét run, đau mỏi cơ khớp toàn thân rã rời, nhức đầu, hắt hơi sổ mũi, mệt lả",
        "Hội chứng cúm mùa, sốt nóng lạnh đột ngột 39 độ, đau nhức mình mẩy khắp người, đau đầu, ho khan nhẹ, chảy nước mũi",
        "Sốt 38.5 độ kèm ớn lạnh, nhức mỏi vai gáy lưng và chân tay, chảy mũi trong, hắt hơi, mệt mỏi nhiều, test cúm A dương tính",
        "Bị cúm 2 ngày nay, sốt ớn lạnh, đau đầu, đau nhức toàn thân không muốn ăn, nghẹt mũi, ho khan nhẹ",
        "Sốt cao đột ngột kèm rét run, đau mỏi cơ toàn thân, nhức đầu, chảy nước mắt nước mũi, không có chấm xuất huyết",
        "Cúm virus, sốt 38.7 độ, đau nhức bắp cơ và khớp, uể oải rã rời, hắt hơi liên tục, phổi trong không ran nổ",
        "Mệt lả người, đau ê ẩm toàn thân, sốt 38.6 độ ớn lạnh từng cơn, sổ mũi trong, rát họng nhẹ, tiểu cầu bình thường",
        "Triệu chứng cúm cấp tính: sốt cao, ớn lạnh, đau nhức cơ toàn thân, đau đầu, nghẹt mũi chảy mũi, ho khan ít",
        "Đau mỏi toàn thân rã rời kèm sốt 38.9 độ, hắt hơi sổ mũi nhiều, nhức đầu, tiếp xúc người bị cúm trong nhà",
        "Cúm mùa không biến chứng, sốt 38.4 độ, gai rét, nhức mỏi cơ khớp, chảy mũi trong, SpO2 99%, phổi sạch",
        "Sốt đột ngột kèm gai lạnh, đau nhức toàn thân và thái dương, hắt hơi sổ mũi, test nhanh Influenza A/B (+)",
        "Cảm cúm nặng, đau nhức mình mẩy, sốt 38.5 độ, ớn lạnh, mệt mỏi nhiều, ho khan nhẹ và chảy nước mũi",
    ],
    "J45": [
        "Khó thở kịch phát về đêm và gần sáng, thở khò khè rít rõ khi thở ra, cảm giác bó chặt nặng ngực, tiền sử hen phế quản",
        "Cơn hen suyễn cấp, khó thở tăng khi gặp thời tiết lạnh hoặc khói bụi, nghe phổi đầy ran rít ran ngáy hai phế trường",
        "Thở khò khè kéo dài, tức nặng ngực, ho khan từng cơn về đêm, đáp ứng tốt khi xịt thuốc giãn phế quản Salbutamol",
        "Tiền sử hen phế quản từ nhỏ, nay lên cơn khó thở thở rít, SpO2 94%, nghe phổi ran rít lan tỏa hai bên, không sốt",
        "Khó thở thì thở ra, tiếng khò khè nghe rõ bằng tai thường, nặng ngực, ho về đêm, dị ứng phấn hoa lông thú",
        "Cơn hen phế quản nhẹ trung bình, thở rít khò khè sau gắng sức, đo lưu lượng đỉnh PEF giảm, cần khí dung giãn phế quản",
        "Nặng tức ngực kèm khò khè khó thở tái diễn nhiều đợt trong năm, phổi nhiều ran rít ran ngáy, X-quang phổi tăng sáng",
        "Khó thở đột ngột sau tiếp xúc bụi nhà, thở khò khè cò cử, ho khan từng cơn, tiền sử gia đình có người bị hen suyễn",
        "Hen phế quản bội nhiễm nhẹ, khò khè nhiều về đêm làm tỉnh giấc, phải ngồi dậy để thở, phổi ran rít hai bên",
        "Thở cò cử khò khè, tức ngực khó thở khi trời trở lạnh, không sốt cao, dùng bình xịt Ventolin thấy dễ thở hơn",
        "Cơn khó thở kiểu hen, thì thở ra kéo dài kèm ran rít ran ngáy lan tỏa hai phổi, tiền sử hen phế quản dị ứng",
        "Khò khè nặng ngực tái phát nhiều lần, khó thở về đêm, phổi ran rít đối xứng hai bên, chẩn đoán hen phế quản",
    ],
    "I20.9": [
        "Đau thắt ngực trái sau xương ức kiểu bóp nghẹt đè nặng khi đi bộ gắng sức, đau lan lên vai trái và mặt trong cánh tay trái",
        "Cơn đau thắt ngực ổn định, đau tức nặng ngực trái kéo dài 5-10 phút khi leo cầu thang, giảm đau khi nghỉ ngơi hoặc ngậm Nitroglycerin",
        "Đau tức bóp nghẹt vùng ngực trái lan lên cổ hàm và cánh tay trái, vã mồ hôi nhẹ, khó thở nhẹ, tiền sử bệnh mạch vành",
        "Nặng tức sau xương ức khi xúc động mạnh hoặc gắng sức, cảm giác như có tảng đá đè lên ngực, ECG có đoạn ST chênh xuống nhẹ",
        "Đau ngực trái âm ỉ thành cơn kiểu thắt nghẹt, lan ra sau lưng và vai trái, kèm hồi hộp, không liên quan đến ho hay hít sâu",
        "Cơn đau thắt ngực xuất hiện khi lao động nặng, đau vùng trước tim bên trái lan tay trái, đỡ khi ngồi nghỉ ngơi",
        "Bệnh nhân nam lớn tuổi đau thắt sau xương ức, tức ngực trái lan lên cằm, có tiền sử tăng huyết áp và hút thuốc lá nhiều năm",
        "Đau bóp nghẹt vùng ngực trái 10 phút, vã mồ hôi, lo âu, điện tâm đồ biến đổi sóng T thiếu máu cơ tim cục bộ",
        "Tức nặng ngực trái khi gắng sức, lan dọc cánh tay trái, hết đau sau 5 phút nghỉ ngơi, nghi thiếu máu cơ tim đau thắt ngực",
        "Đau thắt vùng trước tim, cảm giác bó chặt lồng ngực trái, thở hụt hơi khi đi nhanh, cần đo ECG và men tim Troponin",
        "Cơn đau ngực trái kiểu mạch vành, đè nặng sau xương ức lan vai trái, tiền sử xơ vữa động mạch vành",
        "Đau tức ngực trái từng cơn khi gắng sức, cảm giác bóp nghẹt, giảm nhanh sau khi nghỉ, theo dõi cơn đau thắt ngực",
    ],
    "E78.5": [
        "Xét nghiệm máu định kỳ phát hiện mỡ máu cao, Cholesterol toàn phần 6.9 mmol/L, LDL-C tăng 4.6 mmol/L, Triglyceride 3.4 mmol/L",
        "Tái khám rối loạn chuyển hóa lipid máu, chỉ số Cholesterol và Triglyceride đều vượt ngưỡng bình thường, thừa cân ít vận động",
        "Mỡ máu cao kéo dài, kết quả sinh hóa máu Cholesterol 7.2 mmol/L, Triglyceride 4.1 mmol/L, HDL thấp, đang dùng Atorvastatin",
        "Khám sức khỏe tổng quát thấy rối loạn mỡ máu, LDL-Cholesterol cao 4.8 mmol/L, siêu âm gan nhiễm mỡ nhẹ độ 1",
        "Rối loạn chuyển hóa lipoprotein máu, Triglyceride tăng cao 3.9 mmol/L, Cholesterol toàn phần 6.5 mmol/L, cần tư vấn giảm mỡ",
        "Chỉ số mỡ máu tăng cao, Cholesterol 6.8 mmol/L, LDL 4.4 mmol/L, bệnh nhân hay ăn nhiều đồ chiên rán nội tạng",
        "Theo dõi tăng lipid máu hỗn hợp, xét nghiệm máu lúc đói Triglyceride 3.6 mmol/L, Cholesterol toàn phần tăng, tiếp tục thuốc Statin",
        "Bệnh nhân đến kiểm tra mỡ máu cao, kết quả xét nghiệm Cholesterol 7.0 mmol/L, LDL-C tăng mạnh, không có triệu chứng cấp tính",
        "Rối loạn lipid máu nguyên phát, tăng Cholesterol và tăng Triglyceride máu, vòng bụng lớn, nguy cơ tim mạch chuyển hóa",
        "Kết quả xét nghiệm sinh hóa ghi nhận mỡ máu cao rõ rệt, Cholesterol 6.6 mmol/L, Triglyceride 3.2 mmol/L, cần chỉnh chế độ ăn",
        "Tăng mỡ máu mãn tính, LDL-Cholesterol 4.5 mmol/L, HDL-C giảm 0.9 mmol/L, tái khám lĩnh thuốc hạ mỡ máu Rosuvastatin",
        "Phát hiện tăng Cholesterol máu và Triglyceride máu cao khi xét nghiệm định kỳ, chẩn đoán rối loạn chuyển hóa lipoprotein",
    ],
    "M10": [
        "Sưng nóng đỏ đau dữ dội khớp bàn ngón chân cái bên phải khởi phát đột ngột về đêm, chạm nhẹ cũng đau nhói, acid uric máu tăng 560 umol/L",
        "Cơn gút cấp tính sau bữa tiệc uống nhiều bia và ăn hải sản, khớp ngón chân cái sưng to đỏ bóng, đi lại khập khiễng đau dữ dội",
        "Bệnh gút (Gout), đau nhức dữ dội khớp cổ chân và ngón chân cái về ban đêm, da vùng khớp đỏ nóng căng bóng, acid uric cao 590 umol/L",
        "Đau khớp bàn ngón 1 bàn chân trái sưng nóng đỏ đột ngột lúc nửa đêm, xét nghiệm acid uric máu 540 umol/L, CRP tăng",
        "Tiền sử bệnh gút nhiều năm, nay tái phát cơn sưng đau dữ dội ngón chân cái và khớp gối, có hạt tophi nhỏ quanh khớp",
        "Khớp ngón chân cái sưng phồng đỏ tấy đau buốt không thể mang giày, xét nghiệm máu acid uric tăng cao vượt ngưỡng 520 umol/L",
        "Viêm khớp do tinh thể urat, sưng nóng đỏ đau cấp tính khớp bàn ngón chân cái sau ăn thịt đỏ uống rượu, acid uric cao",
        "Bệnh nhân nam trung niên đau dữ dội ngón chân cái lúc rạng sáng, sưng đỏ nóng rát tại chỗ, tiền sử tăng acid uric máu và bệnh gout",
        "Cơn gout cấp tái phát, khớp cổ chân sưng nóng đỏ đau kịch liệt, hạn chế đi lại, xét nghiệm acid uric 610 umol/L",
        "Sưng đau đỏ khớp ngón chân cái đột ngột, đau tăng mạnh về đêm, xét nghiệm acid uric tăng cao, đáp ứng với Colchicine",
        "Tăng acid uric máu kèm viêm khớp bàn ngón chân cái sưng đỏ nóng đau dữ dội, chẩn đoán cơn gút cấp",
        "Khớp ngón chân cái đau buốt dữ dội sưng đỏ căng bóng sau ăn nội tạng uống bia, chỉ số acid uric 575 umol/L",
    ],
    "N20.0": [
        "Đau quặn thận dữ dội vùng hông lưng phải lan xuống vùng bẹn và bộ phận sinh dục, tiểu buốt tiểu ra máu hồng, siêu âm có sỏi thận 8mm",
        "Cơn đau quặn vùng thắt lưng hông trái đột ngột dữ dội từng cơn, vã mồ hôi, buồn nôn, siêu âm phát hiện sỏi đài bể thận giãn nhẹ",
        "Đau âm ỉ và quặn từng cơn vùng hông lưng phải, rung thận dương tính, nước tiểu có hồng cầu, chụp KUB và siêu âm thấy sỏi thận",
        "Tiền sử sỏi thận, nay đau dữ dội vùng hông lưng lan ra phía trước bụng dưới và đùi trong, tiểu lắt nhắt ra máu đại thể",
        "Siêu âm ổ bụng phát hiện sỏi thận phải kích thước 7mm gây ứ nước nhẹ độ 1, bệnh nhân đau quặn vùng thắt lưng phải",
        "Đau vùng hông lưng một bên lan xuống hố chậu và bẹn, kèm tiểu rắt tiểu hồng, không tư thế giảm đau, nghi sỏi thận niệu quản",
        "Cơn đau quặn thận cấp, đau thắt vùng mạng sườn lưng trái dữ dội, buồn nôn, xét nghiệm nước tiểu có hồng cầu 3+, siêu âm có sỏi",
        "Đau tức nặng vùng hông lưng hai bên, tiền sử tán sỏi thận, siêu âm kiểm tra có sỏi cực dưới thận trái 6mm",
        "Tiểu ra máu kèm đau quặn vùng hông lưng phải lan xuống bẹn, gõ vùng hố thắt lưng đau chói, chẩn đoán sỏi thận",
        "Đau dữ dội vùng lưng hông trái lan xuống vùng bẹn, bứt rứt lăn lộn không tìm được tư thế giảm đau, siêu âm có sỏi thận",
        "Sỏi đường tiết niệu, đau quặn vùng thận trái, buồn nôn, tiểu buốt có hồng cầu vi thể, siêu âm xác định sỏi bể thận 9mm",
        "Khám vì đau hông lưng phải từng cơn kèm tiểu hồng, siêu âm thấy hình ảnh tăng âm kèm bóng cản sỏi thận phải",
    ],
    "R51": [
        "Đau đầu âm ỉ vùng thái dương hai bên, hoa mắt chóng mặt quay cuồng khi thay đổi tư thế đầu, ù tai nhẹ, buồn nôn, huyết áp bình thường 120/75",
        "Rối loạn tiền đình, chóng mặt dữ dội cảm giác nhà cửa xoay tròn khi nằm xuống hoặc xoay người, buồn nôn, đi lại mất thăng bằng",
        "Đau nửa đầu từng cơn kiểu mạch đập vùng thái dương trái, nhạy cảm với ánh sáng và tiếng ồn, buồn nôn, huyết áp 115/75 mmHg",
        "Đau đầu căng thẳng kéo dài nhiều ngày do mất ngủ làm việc máy tính, nặng đầu vùng trán thái dương, không sốt, huyết áp ổn định",
        "Chóng mặt xoay tròn kèm ù tai và buồn nôn khi đứng dậy đột ngột, đau đầu nhẹ, huyết áp 118/76 mmHg, nghi rối loạn tiền đình",
        "Cơn đau nửa đầu Migraine, nhức nhói một bên đầu lan ra hốc mắt, hoa mắt thấy chớp sáng, buồn nôn, không có dấu thần kinh khu trú",
        "Hoa mắt chóng mặt mất thăng bằng, cảm giác chòng chành khi đi lại, đau đầu nhẹ, huyết áp bình thường, không thiếu máu",
        "Đau đầu kéo dài 4 ngày vùng đỉnh và hai thái dương, mệt mỏi mất ngủ, chóng mặt thoáng qua, huyết áp 120/80 mmHg",
        "Chóng mặt kịch phát lành tính khi xoay đầu sang phải, buồn nôn nôn khan, ù tai nhẹ, chẩn đoán rối loạn tiền đình đau đầu",
        "Nhức đầu dữ dội vùng thái dương, chóng mặt quay cuồng phải nhắm mắt nằm yên, huyết áp ổn định 110/70 mmHg",
        "Đau đầu mãn tính kèm choáng váng hoa mắt khi đổi tư thế, ngủ kém, tim phổi bình thường, huyết áp không cao",
        "Cơn chóng mặt xoay tròn, ù tai, đau đầu vùng thái dương, buồn nôn nhẹ, huyết áp 122/78 mmHg, hướng tới rối loạn tiền đình",
    ],
    "L23.9": [
        "Nổi mẩn đỏ và sẩn phù mày đay khắp vùng cánh tay cổ lưng, ngứa ngáy dữ dội sau khi ăn hải sản hoặc tiếp xúc hóa chất tẩy rửa",
        "Viêm da tiếp xúc dị ứng, vùng da cổ tay nổi ban đỏ rát ngứa có mụn nước nhỏ li ti sau khi đeo đồng hồ kim loại hoặc dùng mỹ phẩm mới",
        "Nổi mề đay từng mảng đỏ gồ cao trên da, ngứa nhiều càng gãi càng lan rộng, thay đổi vị trí nhanh, không sốt, không khó thở",
        "Phát ban dị ứng toàn thân, nổi nhiều nốt mẩn đỏ ngứa rát sau thay đổi thời tiết lạnh, da vùng gãi có dấu hiệu vẽ nổi",
        "Ngứa da dữ dội kèm nổi mảng đỏ sưng nề vùng mặt và cẳng tay sau dùng kem bôi lạ, nghi viêm da tiếp xúc dị ứng",
        "Mày đay cấp tính, da nổi nhiều sẩn phù hồng đỏ ngứa ngáy khắp lưng bụng chân tay, tiền sử hay bị dị ứng tôm cua",
        "Da vùng cẳng tay đỏ rát, nổi sẩn ngứa và đóng vảy nhẹ tại vùng tiếp xúc với xi măng xà phòng, chẩn đoán viêm da tiếp xúc",
        "Dị ứng thời tiết gây nổi mẩn đỏ ngứa khắp người, mề đay xuất hiện nhiều về chiều tối, không có chấm xuất huyết dưới da",
        "Nổi ban mẩn ngứa vùng cổ và ngực sau khi dùng nước hoa mới, da đỏ nhẹ rát ngứa, toàn trạng ổn định không sốt",
        "Viêm da dị ứng tiếp xúc, vùng da tiếp xúc sưng đỏ ngứa rát nhiều, nổi mụn nước nhỏ, cần dùng thuốc kháng Histamine",
        "Ngứa ngáy dữ dội kèm nổi mề đay sẩn phù khắp tay chân sau ăn đồ lạ, không sưng môi không khó thở, sinh hiệu bình thường",
        "Phát ban mẩn đỏ ngứa ngoài da khu trú hai cẳng chân và tay, gãi trầy xước nhẹ, chẩn đoán viêm da dị ứng mày đay",
    ],
    "H10.9": [
        "Đau mắt đỏ hai bên 2 ngày nay, kết mạc mắt đỏ rực, cộm xốn như có cát trong mắt, chảy nhiều ghèn vàng dính mi mắt buổi sáng",
        "Viêm kết mạc cấp, mắt phải đỏ ngầu, chảy nước mắt sống liên tục, sưng nhẹ mí mắt, ngứa cộm mắt, thị lực vẫn bình thường",
        "Sáng ngủ dậy hai mí mắt dính chặt nhiều ghèn rỉ mắt màu vàng, lòng trắng mắt đỏ xung huyết, cảm giác cộm rát và sợ ánh sáng nhẹ",
        "Đau mắt đỏ lây từ người trong gia đình, hai mắt đỏ rực, chảy nhiều nước mắt và ghèn, cộm xốn khó chịu, không đau nhức nhãn cầu sâu",
        "Kết mạc mi và kết mạc nhãn cầu sung huyết đỏ rõ, ra nhiều ghèn mắt, ngứa cộm hai mắt, giác mạc trong, chẩn đoán viêm kết mạc",
        "Mắt trái sưng đỏ cộm xốn, chảy nước mắt và rỉ ghèn liên tục 3 ngày, sau đó lan sang mắt phải, không giảm thị lực",
        "Viêm kết mạc dị ứng hoặc virus, hai mắt đỏ ngứa dữ dội, chảy nước mắt trong, phù nhẹ kết mạc mi dưới",
        "Đỏ mắt kéo dài 3 ngày, nhiều ghèn mắt màu trắng vàng, cộm rát khi chớp mắt, mi mắt hơi sưng nề",
        "Bệnh nhân đến khám vì đau mắt đỏ, kết mạc đỏ đều, tiết nhiều ghèn rỉ, hơi sợ sáng, cần nhỏ thuốc kháng sinh chống viêm mắt",
        "Cộm xốn mắt như có dị vật, đỏ lòng trắng mắt hai bên, sáng dậy nhiều ghèn dính lông mi, không chấn thương mắt",
        "Mắt đỏ xung huyết, chảy ghèn mủ nhẹ, ngứa rát khó chịu, đồng tử phản xạ ánh sáng tốt, hướng tới viêm kết mạc cấp",
        "Sưng nhẹ mí mắt kèm đỏ mắt và chảy nhiều ghèn vàng hai bên, lây lan nhanh trong lớp học, chẩn đoán đau mắt đỏ",
    ],
    "D64.9": [
        "Mệt mỏi kéo dài, da xanh xao, niêm mạc mắt và lòng bàn tay nhợt nhạt, hay hoa mắt chóng mặt khi đứng lên, xét nghiệm Hemoglobin giảm 92 g/L, hồng cầu thấp",
        "Thiếu máu mạn tính, người hay mệt đuối sức khi leo cầu thang, tim đập nhanh nhẹ, móng tay dễ gãy, công thức máu Hb 9.5 g/dL, MCV giảm",
        "Da niêm nhợt nhạt rõ, hay hoa mắt ù tai, ăn ngủ kém, kết quả xét nghiệm máu hồng cầu giảm 3.1 T/L, Hemoglobin 88 g/L, Ferritin thấp",
        "Khám vì thường xuyên choáng váng mệt mỏi, niêm mạc mắt nhợt trắng, hồi hộp đánh trống ngực khi gắng sức, chẩn đoán thiếu máu thiếu sắt",
        "Xét nghiệm công thức máu cho thấy thiếu máu rõ: Hgb 90 g/L, Hct 29%, hồng cầu nhỏ nhược sắc, bệnh nhân xanh xao mệt mỏi",
        "Bệnh nhân nữ mệt mỏi hay hoa mắt chóng mặt, rong kinh kéo dài, da xanh niêm mạc nhợt, Hemoglobin giảm còn 96 g/L",
        "Suy nhược mệt mỏi, da nhợt nhạt, khó tập trung, hay lạnh tay chân, xét nghiệm máu thiếu máu với Hb giảm 9.8 g/dL",
        "Da xanh xao, lòng bàn tay trắng bệch, niêm mạc kết mạc nhợt, khó thở nhẹ khi gắng sức, công thức máu hồng cầu và Hb đều giảm thấp",
        "Thiếu máu không đặc hiệu, kết quả huyết học Hemoglobin 94 g/L, MCV 74 fL, bệnh nhân hay choáng váng hoa mắt mệt mỏi",
        "Mệt lả thiếu sức sống nhiều tuần nay, da xanh niêm nhợt, mạch hơi nhanh 98 lần/phút, xét nghiệm máu xác nhận thiếu máu",
        "Hoa mắt chóng mặt kèm da xanh xao niêm mạc nhợt, kết quả xét nghiệm Hgb 86 g/L, hồng cầu 3.0 T/L, cần bổ sung sắt",
        "Niêm mạc mắt và môi nhợt nhạt, hay mệt mỏi hụt hơi khi đi bộ, chỉ số Hemoglobin giảm mạnh 91 g/L, thiếu máu rõ",
    ],
    "K35.8": [
        "Đau bụng âm ỉ quanh rốn từ tối qua sau đó khu trú rõ về hố chậu phải, đau tăng dần, sốt nhẹ 38.1 độ, buồn nôn, ấn điểm McBurney đau chói, phản ứng thành bụng (+)",
        "Viêm ruột thừa cấp, đau bụng vùng hố chậu phải liên tục 12 giờ, chán ăn buồn nôn, bạch cầu tăng cao 15.2 G/L, siêu âm ruột thừa đường kính 9mm đè không xẹp",
        "Đau bụng dưới bên phải dữ dội tăng khi ho hoặc cử động, sốt 38.2 độ, khám bụng có đề kháng thành bụng vùng hố chậu phải, dấu hiệu Blumberg dương tính",
        "Khởi phát đau thượng vị và quanh rốn rồi chuyển dần xuống hố chậu phải, buồn nôn, không tiêu chảy, ấn hố chậu phải đau chói, bạch cầu đa nhân trung tính tăng",
        "Đau hố chậu phải 1 ngày nay ngày càng đau nhiều, đi phải khom người, sốt nhẹ 37.9 độ, điểm McBurney dương tính rõ, siêu âm thấy hình ảnh viêm ruột thừa",
        "Bệnh nhân nhập khám cấp cứu vì đau bụng dưới bên phải, ấn có phản ứng dội hố chậu phải, buồn nôn chán ăn, WBC 14.8 G/L, CRP tăng",
        "Đau âm ỉ rồi nhói liên tục hố chậu phải, buồn nôn, sốt 38 độ, không tiểu buốt, siêu âm bụng ghi nhận ruột thừa viêm sưng to kèm dịch quanh ruột thừa",
        "Hội chứng nhiễm trùng kèm đau khu trú hố chậu phải, đề kháng thành bụng rõ tại điểm McBurney, nghi ngờ cao viêm ruột thừa cấp cần hội chẩn ngoại khoa",
        "Đau bụng quanh rốn lan xuống hố chậu phải 8 tiếng nay, ăn vào buồn nôn, ấn đau chói hố chậu phải, bạch cầu máu tăng 16.0 G/L",
        "Đau vùng bụng dưới bên phải tăng dần khi bước đi hoặc ấn sâu, sốt nhẹ 38.1 độ, siêu âm hình ảnh ngón tay ruột thừa đường kính 10mm",
        "Viêm ruột thừa cấp tính, đau hố chậu phải rõ, phản ứng thành bụng dương tính, buồn nôn, bạch cầu tăng mạnh và CRP 45 mg/L",
        "Đau khu trú hố chậu phải liên tục không giảm, chán ăn buồn nôn, ấn điểm McBurney đau nhói kèm phản ứng dội, chỉ định phẫu thuật ngoại khoa",
    ],
}


def build_dataset() -> tuple[list[str], list[str]]:
    texts: list[str] = []
    labels: list[str] = []
    for code, samples in RAW_SAMPLES.items():
        for s in samples:
            texts.append(s)
            labels.append(code)
    return texts, labels


def top_k_accuracy(proba: np.ndarray, classes: np.ndarray, y_true: list[str], k: int = 3) -> float:
    hits = 0
    for row, truth in zip(proba, y_true):
        top_idx = np.argsort(row)[::-1][:k]
        top_labels = [classes[i] for i in top_idx]
        if truth in top_labels:
            hits += 1
    return hits / len(y_true)


def create_pipeline(c_value: float = 4.0) -> Pipeline:
    features = FeatureUnion(
        [
            (
                "word_tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    ngram_range=(1, 2),
                    sublinear_tf=True,
                    min_df=1,
                ),
            ),
            (
                "char_tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    sublinear_tf=True,
                    min_df=2,
                ),
            ),
        ]
    )
    clf = LogisticRegression(
        C=c_value,
        max_iter=1000,
        class_weight="balanced",
        random_state=42,
    )
    return Pipeline([("features", features), ("clf", clf)])


def main() -> None:
    t0 = time.perf_counter()
    texts, labels = build_dataset()

    X_train, X_test, y_train, y_test = train_test_split(
        texts,
        labels,
        test_size=0.25,
        random_state=42,
        stratify=labels,
    )

    # Tối ưu siêu tham số C bằng Stratified 5-Fold Cross Validation trên tập Train
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    candidates = [1.0, 2.5, 4.0, 6.0, 10.0]
    tuning_results = []
    best_c = 4.0
    best_cv_score = -1.0

    for c_val in candidates:
        pipe = create_pipeline(c_val)
        scores = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="f1_macro")
        mean_score = float(np.mean(scores))
        tuning_results.append({"C": c_val, "cv_f1_macro": round(mean_score, 4)})
        if mean_score > best_cv_score:
            best_cv_score = mean_score
            best_c = c_val

    # Đánh giá mô hình tối ưu trên tập Test độc lập (held-out)
    eval_model = create_pipeline(best_c)
    eval_model.fit(X_train, y_train)
    y_pred = eval_model.predict(X_test)
    y_proba = eval_model.predict_proba(X_test)
    classes = eval_model.named_steps["clf"].classes_

    top1_acc = float(accuracy_score(y_test, y_pred))
    top3_acc = float(top_k_accuracy(y_proba, classes, y_test, k=3))
    macro_f1 = float(f1_score(y_test, y_pred, average="macro"))
    weighted_f1 = float(f1_score(y_test, y_pred, average="weighted"))
    per_class = classification_report(y_test, y_pred, output_dict=True, zero_division=0)

    # Huấn luyện lại bản production trên 100% dữ liệu để đạt chất lượng tốt nhất khi đóng gói API
    final_model = create_pipeline(best_c)
    final_model.fit(texts, labels)

    artifact = {
        "model": final_model,
        "catalog": ICD10_CATALOG,
        "version": "2.5.0-sklearn-25icd",
        "trained_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "best_C": best_c,
        "num_samples": len(texts),
        "num_classes": len(ICD10_CATALOG),
    }

    model_path = MODELS_DIR / "icd10_model.joblib"
    joblib.dump(artifact, model_path, compress=3)
    model_size_kb = round(os.path.getsize(model_path) / 1024, 2)

    # Đo độ trễ suy luận trung bình trên 50 lượt gọi
    sample_query = "Sốt cao 38.6 độ, ho đờm vàng đục, đau ngực phải, X-quang mờ đáy phổi phải, CRP 68 mg/L"
    latencies_ms = []
    for _ in range(50):
        s_t = time.perf_counter()
        final_model.predict_proba([sample_query])
        latencies_ms.append((time.perf_counter() - s_t) * 1000)

    metrics = {
        "model_version": artifact["version"],
        "trained_at": artifact["trained_at"],
        "train_duration_sec": round(time.perf_counter() - t0, 3),
        "dataset": {
            "total_samples": len(texts),
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "num_classes": len(ICD10_CATALOG),
            "classes": list(ICD10_CATALOG.keys()),
        },
        "hyperparameter_tuning": {
            "best_C": best_c,
            "best_cv_f1_macro": round(best_cv_score, 4),
            "candidates": tuning_results,
        },
        "test_evaluation": {
            "top1_accuracy": round(top1_acc, 4),
            "top3_accuracy": round(top3_acc, 4),
            "macro_f1": round(macro_f1, 4),
            "weighted_f1": round(weighted_f1, 4),
        },
        "inference_latency_ms": {
            "avg_ms": round(float(np.mean(latencies_ms)), 3),
            "p50_ms": round(float(np.percentile(latencies_ms, 50)), 3),
            "p95_ms": round(float(np.percentile(latencies_ms, 95)), 3),
        },
        "artifact": {
            "path": str(model_path),
            "size_kb": model_size_kb,
        },
        "per_class_f1": {
            code: round(per_class[code]["f1-score"], 4)
            for code in ICD10_CATALOG
            if code in per_class
        },
    }

    metrics_path = MODELS_DIR / "metrics.json"
    metrics_path.write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")

    print("=== HUAN LUYEN MO HINH AI-02 (ICD-10) THANH CONG ===")
    print(f"- Best C (5-fold CV): {best_c} (CV Macro-F1: {best_cv_score:.4f})")
    print(f"- Test Top-1 Accuracy: {top1_acc*100:.2f}% | Top-3 Accuracy: {top3_acc*100:.2f}%")
    print(f"- Test Macro-F1: {macro_f1:.4f} | Weighted-F1: {weighted_f1:.4f}")
    print(f"- Avg Inference Latency: {metrics['inference_latency_ms']['avg_ms']} ms")
    print(f"- Saved weights: {model_path} ({model_size_kb} KB)")
    print(f"- Saved metrics: {metrics_path}")


if __name__ == "__main__":
    main()
