"""Build the editable guide from the same content used by the design-system tab.

Run with the document skill's bundled Python. Render and inspect every output page
before copying the final PDF into site/design-system/downloads.
"""
import argparse
import json
from io import BytesIO
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / 'scripts/data/light-mode-guide.json').read_text())


def shade(cell, fill):
    element = OxmlElement('w:shd')
    element.set(qn('w:fill'), fill)
    cell._tc.get_or_add_tcPr().append(element)


def hyperlink(paragraph, text, url):
    link = OxmlElement('w:hyperlink')
    link.set(qn('r:id'), paragraph.part.relate_to(url,
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', is_external=True))
    run = OxmlElement('w:r')
    properties = OxmlElement('w:rPr')
    color = OxmlElement('w:color'); color.set(qn('w:val'), '7553C7')
    underline = OxmlElement('w:u'); underline.set(qn('w:val'), 'single')
    properties.extend([color, underline]); run.append(properties)
    value = OxmlElement('w:t'); value.text = text; run.append(value)
    link.append(run); paragraph._p.append(link)


def add_table(document, block):
    table = document.add_table(rows=1, cols=len(block['headers']))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for col, width in zip(table.columns, block['widths']): col.width = Inches(width)
    properties = table._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for edge in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        item = OxmlElement(f'w:{edge}')
        for key, value in [('val', 'single'), ('sz', '4'), ('color', 'D9D9D9')]: item.set(qn(f'w:{key}'), value)
        borders.append(item)
    properties.append(borders)
    margins = OxmlElement('w:tblCellMar')
    for edge, value in [('top', '72'), ('bottom', '72'), ('left', '90'), ('right', '90')]:
        item = OxmlElement(f'w:{edge}'); item.set(qn('w:w'), value); item.set(qn('w:type'), 'dxa'); margins.append(item)
    properties.append(margins)
    repeat = OxmlElement('w:tblHeader'); table.rows[0]._tr.get_or_add_trPr().append(repeat)
    for index, label in enumerate(block['headers']):
        cell = table.rows[0].cells[index]; cell.width = Inches(block['widths'][index])
        cell.text = label; shade(cell, '343841')
        for run in cell.paragraphs[0].runs: run.bold = True; run.font.color.rgb = RGBColor.from_string('FFFFFF')
    for row_index, values in enumerate(block['rows']):
        cells = table.add_row().cells
        cant_split = OxmlElement('w:cantSplit'); table.rows[-1]._tr.get_or_add_trPr().append(cant_split)
        for index, value in enumerate(values):
            cell = cells[index]; cell.width = Inches(block['widths'][index]); cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            paragraph = cell.paragraphs[0]
            if block.get('kind') == 'palette' and index == 1:
                image = Image.new('RGB', (64, 64), '#FFFFFF')
                ImageDraw.Draw(image).ellipse((4, 4, 60, 60), fill=value, outline='#D1D5DB', width=2)
                stream = BytesIO(); image.save(stream, 'PNG'); stream.seek(0)
                paragraph.add_run().add_picture(stream, width=Inches(.13))
                paragraph.add_run(' ')
            paragraph.add_run(value)
            if index == 0: paragraph.runs[-1].bold = True
            if row_index % 2 == 1: shade(cell, 'F5F7F9')
    for row in table.rows:
        for cell in row.cells:
            for paragraph in cell.paragraphs:
                paragraph.paragraph_format.space_after = Pt(0)
                paragraph.paragraph_format.line_spacing = 1.08
                for run in paragraph.runs: run.font.size = Pt(10)
    document.add_paragraph().paragraph_format.space_after = Pt(0)


def build(output):
    doc = Document()
    doc.core_properties.title = DATA['title']
    doc.core_properties.subject = 'Light-mode design guidance for Product Design and Marketing'
    doc.core_properties.author = 'Trend Hunter'
    doc.core_properties.keywords = 'light mode, design system, marketing, newsletters'
    sec = doc.sections[0]
    sec.page_width = Inches(8.5); sec.page_height = Inches(11)
    sec.top_margin = Inches(.62); sec.bottom_margin = Inches(.62)
    sec.left_margin = Inches(.75); sec.right_margin = Inches(.75)
    sec.header_distance = Inches(.27); sec.footer_distance = Inches(.27)
    styles = doc.styles
    for name in ['Normal', 'Body Text', 'List Bullet', 'List Number']:
        style = styles[name]; style.font.name = 'Arial'; style.font.size = Pt(11)
        style.font.color.rgb = RGBColor.from_string('0F0F0F')
        style.paragraph_format.line_spacing = 1.14
        style.paragraph_format.space_after = Pt(7)
    for name, size in [('Title', 30), ('Heading 1', 25), ('Heading 2', 17)]:
        style = styles[name]; style.font.name = 'Arial'; style.font.size = Pt(size)
        style.font.bold = True; style.font.color.rgb = RGBColor(0, 0, 0)
        style.paragraph_format.space_before = Pt(10 if name == 'Heading 2' else 0)
        style.paragraph_format.space_after = Pt(8)
        style.paragraph_format.keep_with_next = True
        # The stock Word template contains a blue rule below Title. Remove it.
        for border in style.element.xpath('./w:pPr/w:pBdr'): border.getparent().remove(border)
    for name in ['Normal', 'Body Text', 'List Bullet', 'List Number', 'Title', 'Heading 1', 'Heading 2', 'Subtitle']:
        fonts = styles[name].element.find(qn('w:rPr'))
        if fonts is not None:
            for entry in fonts.findall(qn('w:rFonts')):
                for attr in list(entry.attrib):
                    if 'theme' in attr.lower(): del entry.attrib[attr]
    styles['Subtitle'].font.name = 'Arial'; styles['Subtitle'].font.size = Pt(11)
    styles['Subtitle'].font.color.rgb = RGBColor(0, 0, 0)
    header = sec.header.paragraphs[0]
    header.text = 'TREND HUNTER    /    DESIGN SYSTEM'
    header.runs[0].font.name = 'Arial'; header.runs[0].font.size = Pt(8)
    header.runs[0].font.color.rgb = RGBColor(0, 0, 0)
    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    footer.add_run(f'Light Mode Guide  |  Version {DATA["version"]}  |  ')
    field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); footer._p.append(field)
    for run in footer.runs: run.font.name = 'Arial'; run.font.size = Pt(8)
    for page_index, page in enumerate(DATA['pages']):
        if page_index:
            doc.add_page_break()
            doc.add_paragraph(page['title'], style='Heading 1')
        else:
            doc.add_paragraph('Trend Hunter\nLight Mode Design Guide', style='Title')
            doc.add_paragraph(f'For Product, Design and Marketing  |  {DATA["updated"]}', style='Subtitle')
            doc.add_paragraph(DATA['intro'])
            doc.add_paragraph(DATA['scope'])
        for section in page['sections']:
            doc.add_paragraph(section['title'], style='Heading 2')
            for block in section['blocks']:
                kind = block['type']
                if kind == 'paragraph': doc.add_paragraph(block['text'])
                elif kind == 'table': add_table(doc, block)
                elif kind in ('bullets', 'numbered'):
                    for item in block['items']: doc.add_paragraph(item, style='List Bullet' if kind == 'bullets' else 'List Number')
                elif kind == 'sources':
                    for source in DATA['sources']:
                        paragraph = doc.add_paragraph()
                        paragraph.paragraph_format.space_after = Pt(4)
                        paragraph.add_run(f'[{source["id"]}] ')
                        hyperlink(paragraph, source['label'], source['url'])
    output.parent.mkdir(parents=True, exist_ok=True)
    doc.save(output)
    print(output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=ROOT / 'site/design-system/downloads/trend-hunter-light-mode-guide.docx')
    build(parser.parse_args().output)
