"""
MedAI HIS — G3.2: Huấn luyện & Tối ưu mô hình AI gợi ý mã ICD-10 (AI-02)
- Dữ liệu lâm sàng tiếng Việt chuẩn hóa cho 11 nhóm bệnh ICD-10 trọng tâm trong HIS_AI_DB
- Kiến trúc: FeatureUnion(TF-IDF Word N-gram + Char N-gram) + LogisticRegression tối ưu C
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
}

# Tập mẫu lâm sàng tiếng Việt đa dạng (triệu chứng + khám thực thể + CLS) cho 11 mã ICD-10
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
        "version": "2.4.0-sklearn",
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
