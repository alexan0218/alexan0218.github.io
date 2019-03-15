class UI {
    static addImage(path, place, city, state) {
        const list = document.querySelector('#image-list');
        const row = document.createElement('div');
        row.setAttribute('class', 'col-12 col-md-6 col-lg-3');
        row.innerHTML = `
            <div class="portfolio-content">
                <figure>
                    <img src="images/${path}.JPG">
                </figure>

                <div class="entry-content flex flex-column align-items-center justify-content-center">
                    <h3>${place}</h3>
                    <ul class="flex flex-wrap justify-content-center">
                        <li style="color: grey; font-size: 14px;">${city} </li>
                        <li style="color: grey; font-size: 14px;">${state}</li>
                    </ul>
                </div>
            </div>
        `;
        list.appendChild(row);
    }
}
UI.addImage('2019orl/1','Universal Studio','Orlando','FL');
UI.addImage('2019orl/2','Universal Studio','Orlando','FL');
UI.addImage('2019orl/3','Universal Studio','Orlando','FL');
UI.addImage('2019orl/4','Walt Disney World','Orlando','FL');
UI.addImage('2019orl/5','Walt Disney World','Orlando','FL');

UI.addImage('school/1','Cornell','Ithaca','NY');
UI.addImage('school/2','Cornell','Ithaca','NY');
UI.addImage('school/3','Cornell','Ithaca','NY');
UI.addImage('school/4','Cornell','Ithaca','NY');
UI.addImage('school/5','The Greek Peak','Cortland','NY');
UI.addImage('school/7','Time Square','New York City','NY');

UI.addImage('school/6','Tybee Island','Savannah','GA');

UI.addImage('2018crb/1','Labadee','Haiti','');
UI.addImage('2018crb/2','Labadee','Haiti','');
UI.addImage('2018crb/3','Mar Caribe','Mexico','');
UI.addImage('2018crb/4','Labadee','Haiti','');
UI.addImage('2018crb/5','Labadee','Haiti','');
UI.addImage('2018crb/6','Saint Ann','Jamaica','');
UI.addImage('2018crb/7','Saint Ann','Jamaica','');
UI.addImage('2018crb/8','Saint Ann','Jamaica','');
UI.addImage('2018crb/9','Caribbean Sea','Middle of Nowhere','');
UI.addImage('2018crb/10','Saint Ann','Jamaica','');
UI.addImage('2018crb/11','Saint Ann','Jamaica','');
UI.addImage('2018crb/12','Port Cozumel','Mexico','');
UI.addImage('2018crb/13','Chichén Itzá','Mexico','');
UI.addImage('2018crb/14','A towel creature','On the cruise','');

UI.addImage('2017la/1','Santa Monica','Los Angeles','CA');
UI.addImage('2017la/2','Sunset@Santa Monica','Los Angeles','CA');
UI.addImage('2017la/3','Santa Monica','Los Angeles','CA');
UI.addImage('2017la/4','Malibu','Los Angeles','CA');
UI.addImage('2017la/5','The Getty','Los Angeles','CA');
UI.addImage('2017la/6','The Horseshoe Bend','Page','AZ');
UI.addImage('2017la/7','Lake Powell','Page','AZ');
UI.addImage('2017la/8','The Antelope Canyon','Page','AZ');
UI.addImage('2017la/9','Malibu','Los Angeles','CA');
UI.addImage('2017la/10','USS Midway Museum','San Diego','CA');
UI.addImage('2017la/11','\'Irises\'','Los Angeles','CA');

UI.addImage('2017jp/1','Oyamadai','Tokyo','Japan');
UI.addImage('2017jp/2','Rakuten HQ','Tokyo','Japan');
UI.addImage('2017jp/3','Futako-Tamagawa','Tokyo','Japan');
UI.addImage('2017jp/4','Tokyo Nightview','Tokyo','Japan');
UI.addImage('2017jp/5','Tokyo Sky Tree','Tokyo','Japan');
UI.addImage('2017jp/6','Minato Mirai','Yokohama','Japan');
UI.addImage('2017jp/7','Ginza','Tokyo','Japan');
UI.addImage('2017jp/8','Chukagai','Yokohama','Japan');
UI.addImage('2017jp/9','Kaigandori','Yokohama','Japan');
UI.addImage('2017jp/10','Kaigandori','Yokohama','Japan');
UI.addImage('2017jp/11','Imperial Palace','Tokyo','Japan');
UI.addImage('2017jp/12','Odaiba','Tokyo','Japan');
UI.addImage('2017jp/13','Odaiba','Tokyo','Japan');
