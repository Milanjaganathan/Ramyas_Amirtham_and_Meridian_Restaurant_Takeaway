import argparse
import ipaddress
from pathlib import Path
from urllib.parse import urlsplit


def validate_url(value):
    url = urlsplit(value)

    if url.scheme != "https":
        raise ValueError(
            "Production QR code requires an HTTPS URL."
        )

    host = url.hostname

    if not host:
        raise ValueError("Invalid website hostname.")

    if url.username or url.password:
        raise ValueError(
            "Credentials are not allowed in QR URLs."
        )

    if (
        host == "localhost"
        or host.endswith(".localhost")
        or host.endswith(".local")
        or "." not in host
    ):
        raise ValueError(
            "Use a public production website URL."
        )

    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None

    if address is not None and not address.is_global:
        raise ValueError(
            "Private or local IP addresses are not allowed."
        )

    return value


def generate_qr(url, output_dir):
    import qrcode
    from qrcode.constants import ERROR_CORRECT_H
    from qrcode.image.svg import SvgPathImage

    output_dir = Path(output_dir)

    output_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    png_path = output_dir / "amirtham-menu-qr.png"
    svg_path = output_dir / "amirtham-menu-qr.svg"

    if png_path.exists() or svg_path.exists():
        raise FileExistsError(
            "QR output already exists. "
            "Choose a new output directory."
        )

    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_H,
        box_size=40,
        border=4,
    )

    qr.add_data(url)
    qr.make(fit=True)

    png_image = qr.make_image(
        fill_color="black",
        back_color="white",
    )

    svg_image = qr.make_image(
        image_factory=SvgPathImage,
    )

    png_image.save(png_path)
    svg_image.save(svg_path)

    print("QR code generated successfully.")
    print("Website URL:", url)
    print("PNG:", png_path.resolve())
    print("SVG:", svg_path.resolve())


def main():
    parser = argparse.ArgumentParser(
        description="Amirtham Digital Menu QR Generator"
    )

    parser.add_argument(
        "--url",
        required=True,
        help="Public HTTPS customer website URL",
    )

    parser.add_argument(
        "--output",
        default="qr-output",
        help="QR code output directory",
    )

    args = parser.parse_args()

    try:
        url = validate_url(args.url)

        generate_qr(
            url,
            args.output,
        )

    except (ValueError, FileExistsError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()